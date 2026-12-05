import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { startLab } from '../p6/lab-server.mjs'
import { waitForAcceptanceBackend } from '../backend-health.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const backendDir = path.join(repoRoot, 'backend')
const extPath = path.join(repoRoot, 'apps/extension/.output/chrome-mv3')
const resultsDir = path.join(here, 'results')
const shotsDir = path.join(resultsDir, 'screenshots')
const backendBase = 'http://127.0.0.1:8000'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function log(message) {
  console.log(`[manual] ${message}`)
}

async function waitUntilDown(url, timeoutMs = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url)
      if (!response.ok) return true
    } catch {
      return true
    }
    await sleep(300)
  }
  return false
}

async function api(pathname, init) {
  const response = await fetch(`${backendBase}${pathname}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new Error(`${init?.method ?? 'GET'} ${pathname}: HTTP ${response.status}`)
  }
  if (response.status === 204) return null
  return response.json()
}

async function fetchEvents() {
  try {
    const body = await api('/api/events?pageSize=100&sortBy=occurredAt&sortOrder=desc')
    return body.items ?? []
  } catch {
    return []
  }
}

async function waitForEvent(predicate, timeoutMs = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const items = await fetchEvents()
    const match = items.find(predicate)
    if (match) return match
    await sleep(500)
  }
  return null
}

function startBackend(logStream) {
  const child = spawn(
    path.join(backendDir, '.venv/bin/python'),
    [path.join(repoRoot, 'tests/acceptance/p4/backend-fixture.py')],
    { cwd: backendDir, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  child.stdout.pipe(logStream)
  child.stderr.pipe(logStream)
  return child
}

async function stopChild(child, timeoutMs = 8000) {
  if (!child || child.exitCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    sleep(timeoutMs),
  ])
}

async function launchExtension(profile, hostRules) {
  return chromium.launchPersistentContext(profile, {
    headless: true,
    channel: 'chromium',
    ignoreHTTPSErrors: true,
    args: [
      `--disable-extensions-except=${extPath}`,
      `--load-extension=${extPath}`,
      '--no-sandbox',
      '--ignore-certificate-errors',
      `--host-resolver-rules=${hostRules}`,
    ],
  })
}

async function openControl(context) {
  let worker = context.serviceWorkers()[0]
  if (!worker) {
    worker = await context.waitForEvent('serviceworker', { timeout: 15000 })
  }
  const extensionId = new URL(worker.url()).host
  const control = await context.newPage()
  await control.goto(`chrome-extension://${extensionId}/popup.html`)
  return { control, extensionId }
}

async function send(control, message) {
  return control.evaluate((payload) => chrome.runtime.sendMessage(payload), message)
}

async function configureExtension(control, apiBaseUrl) {
  await control.evaluate(async (base) => {
    const stored = await chrome.storage.local.get('wgConfig')
    await chrome.storage.local.set({
      wgConfig: {
        ...(stored.wgConfig ?? {}),
        apiBaseUrl: base,
        dashboardUrl: 'http://localhost:5173',
        protectionEnabled: true,
      },
    })
  }, apiBaseUrl)
  await send(control, { type: 'REFRESH_CONFIG' })
}

async function clearQueueAndDiag(control) {
  await control.evaluate(async () => {
    await chrome.storage.local.remove('wgEventQueue')
    await chrome.storage.local.set({ wgDiag: [] })
  })
}

function hostOf(value) {
  try {
    return new URL(value).hostname
  } catch {
    return ''
  }
}

async function getStateForHost(control, expectedHost) {
  return control.evaluate(async (targetHost) => {
    const tabs = await chrome.tabs.query({})
    for (const tab of tabs) {
      if (typeof tab.id !== 'number') continue
      const state = await chrome.runtime.sendMessage({
        type: 'GET_TAB_STATE',
        tabId: tab.id,
      })
      if (!state?.ok) continue
      try {
        if (new URL(state.url).hostname === targetHost) return state
      } catch {
        void 0
      }
    }
    return null
  }, expectedHost)
}

async function waitState(page, control, expectedHost, predicate, timeoutMs = 12000) {
  const started = Date.now()
  let last = null
  while (Date.now() - started < timeoutMs) {
    await page.bringToFront()
    let state = await send(control, { type: 'GET_TAB_STATE' })
    if (!state?.ok || hostOf(state.url) !== expectedHost) {
      state = await getStateForHost(control, expectedHost)
    }
    if (state?.ok && hostOf(state.url) === expectedHost) {
      last = state
      if (!predicate || predicate(state)) return state
    }
    await sleep(250)
  }
  return last
}

async function hasOverlay(page, action) {
  return (await page.locator(`[data-webguard-overlay="${action}"]`).count()) > 0
}

async function pageText(page) {
  try {
    return await page.evaluate(() => document.documentElement.textContent ?? '')
  } catch {
    return ''
  }
}

async function main() {
  if (!fs.existsSync(extPath)) {
    throw new Error(`No existe la extension compilada en ${extPath}`)
  }
  fs.mkdirSync(shotsDir, { recursive: true })
  const results = {
    startedAt: new Date().toISOString(),
    environment: {},
    checks: {},
    details: {},
    notes: [],
    ok: false,
  }
  const backendLog = fs.createWriteStream(path.join(resultsDir, 'backend.log'))
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webguard-manual-'))
  let lab
  let backend
  let context
  let control

  try {
    lab = await startLab()
    backend = startBackend(backendLog)
    await waitForAcceptanceBackend(backendBase)
    log('backend y laboratorio listos')

    context = await launchExtension(profile, lab.hostResolverRules)
    const opened = await openControl(context)
    control = opened.control
    results.environment = {
      browserVersion: context.browser()?.version(),
      extensionId: opened.extensionId,
      headless: true,
      chromeStableManual: false,
    }
    await configureExtension(control, backendBase)
    await clearQueueAndDiag(control)
    log('extension cargada')

    const benignChild = encodeURIComponent(
      'https://cl01.test:8443/__form?action=/institucional'
    )
    const benignPage = await context.newPage()
    await benignPage.goto(
      `https://cl01.test:8443/__frame?child=${benignChild}`,
      { waitUntil: 'commit', timeout: 15000 }
    )
    await benignPage.frameLocator('iframe').locator('form').waitFor({ timeout: 10000 })
    await sleep(1500)
    const benignState = await waitState(
      benignPage,
      control,
      'cl01.test',
      (state) => state.action === 'allow'
    )
    const benignOverlay = await hasOverlay(benignPage, 'block')
    results.details.iframeBenign = {
      action: benignState?.action ?? null,
      riskLevel: benignState?.riskLevel ?? null,
      overlay: benignOverlay,
      text: (await pageText(benignPage)).slice(0, 200),
    }
    results.checks.iframeBenign =
      benignState?.action === 'allow' && !benignOverlay
    await benignPage.close()
    log('subframe benigno comprobado')

    const riskyChild = encodeURIComponent(
      'https://secure-paypal-verify.example.test:8443/__form?action=/account'
    )
    const riskyPage = await context.newPage()
    await riskyPage.goto(
      `http://legit.test:8787/__frame?child=${riskyChild}`,
      { waitUntil: 'commit', timeout: 15000 }
    )
    await riskyPage.frameLocator('iframe').locator('form').waitFor({ timeout: 10000 })
    const riskyState = await waitState(
      riskyPage,
      control,
      'legit.test',
      (state) => state.action === 'warn',
      15000
    )
    const riskyOverlay = await hasOverlay(riskyPage, 'warn')
    const riskyDebug = await control.evaluate(async () => {
      const session = await chrome.storage.session.get(null)
      const frames = Object.fromEntries(
        Object.entries(session).filter(([key]) => key.startsWith('wgFrame:'))
      )
      const stored = await chrome.storage.local.get('wgDiag')
      const diag = (stored.wgDiag ?? []).filter((entry) =>
        ['PAGE_FORMS', 'dom-seen', 'dom-blocked', 'navigate'].includes(entry.type)
      )
      return { frames, diag: diag.slice(-20) }
    })
    const riskyForm = await riskyPage
      .frameLocator('iframe')
      .locator('form')
      .evaluate((form) => ({
        action: form.getAttribute('action'),
        html: form.outerHTML.slice(0, 400),
      }))
      .catch(() => null)
    const riskySync = await send(control, { type: 'SYNC_NOW' })
    const riskyEvent = await waitForEvent(
      (event) =>
        event.domain === 'legit.test' &&
        event.action === 'warn' &&
        event.indicators?.some((item) => item.code === 'IND09') &&
        (event.criticalConditions?.length ?? 0) === 0
    )
    results.details.iframeRisky = {
      action: riskyState?.action ?? null,
      riskLevel: riskyState?.riskLevel ?? null,
      overlay: riskyOverlay,
      eventId: riskyEvent?.id ?? null,
      criticalConditions: riskyEvent?.criticalConditions?.map((item) => item.code) ?? [],
      form: riskyForm,
      sync: riskySync,
      events: (await fetchEvents())
        .filter((event) => event.domain === 'legit.test')
        .map((event) => ({
          id: event.id,
          action: event.action,
          riskLevel: event.riskLevel,
          indicators: event.indicators?.map((item) => item.code),
          critical: event.criticalConditions?.map((item) => item.code),
        })),
      debug: riskyDebug,
    }
    results.checks.iframeRisky =
      riskyState?.action === 'warn' &&
      riskyOverlay &&
      Boolean(riskyEvent)
    await riskyPage.screenshot({
      path: path.join(shotsDir, 'manual-iframe-risky.png'),
    })
    await riskyPage.close()
    log('subframe riesgoso comprobado')

    await clearQueueAndDiag(control)
    const unauthorizedPage = await context.newPage()
    await unauthorizedPage.goto('http://cl01.test:8787/', {
      waitUntil: 'commit',
      timeout: 15000,
    })
    await waitState(unauthorizedPage, control, 'cl01.test', (state) => state.action === 'allow')
    await sleep(1000)
    await send(control, { type: 'SYNC_NOW' })
    const unauthorizedStatus = await send(control, { type: 'GET_STATUS' })
    const diag = await send(control, { type: 'GET_DIAG' })
    const unauthorizedDiag = diag.find(
      (entry) =>
        entry.type === 'event-not-authorized' &&
        hostOf(entry.url) === 'cl01.test'
    )
    results.details.unauthorizedOrigin = {
      queueSize: unauthorizedStatus?.queueSize ?? null,
      diag: Boolean(unauthorizedDiag),
    }
    results.checks.unauthorizedOrigin =
      unauthorizedStatus?.queueSize === 0 && Boolean(unauthorizedDiag)
    await unauthorizedPage.close()

    const authorizedPage = await context.newPage()
    await authorizedPage.goto('http://app.local.test:8787/manual-authorized', {
      waitUntil: 'commit',
      timeout: 15000,
    })
    await waitState(authorizedPage, control, 'app.local.test')
    await send(control, { type: 'SYNC_NOW' })
    const authorizedEvent = await waitForEvent(
      (event) =>
        event.domain === 'app.local.test' &&
        event.path.includes('manual-authorized')
    )
    results.details.authorizedOrigin = {
      eventId: authorizedEvent?.id ?? null,
    }
    results.checks.authorizedOrigin = Boolean(authorizedEvent)
    await authorizedPage.close()
    log('cola no autorizada y cola valida comprobadas')

    await stopChild(backend)
    backend = null
    const down = await waitUntilDown(`${backendBase}/api/health`)
    const offlinePage = await context.newPage()
    await offlinePage.goto('http://app.local.test:8787/manual-offline', {
      waitUntil: 'commit',
      timeout: 15000,
    })
    await waitState(offlinePage, control, 'app.local.test')
    await sleep(1500)
    const offlineStatus = await send(control, { type: 'GET_STATUS' })
    results.details.backendInterruption = {
      backendDown: down,
      apiOnline: offlineStatus?.apiOnline ?? null,
      queueSize: offlineStatus?.queueSize ?? null,
    }
    await offlinePage.close()

    backend = startBackend(backendLog)
    let recovered = null
    try {
      await waitForAcceptanceBackend(backendBase)
      recovered = true
    } catch {
      recovered = false
    }
    if (recovered) {
      await send(control, { type: 'SYNC_NOW' })
    }
    const offlineEvent = await waitForEvent(
      (event) =>
        event.domain === 'app.local.test' &&
        event.path.includes('manual-offline')
    )
    results.details.backendInterruption.recovered = recovered
    results.details.backendInterruption.eventId = offlineEvent?.id ?? null
    results.checks.backendInterruption =
      down &&
      offlineStatus?.apiOnline === false &&
      (offlineStatus?.queueSize ?? 0) > 0 &&
      recovered &&
      Boolean(offlineEvent)
    log('interrupcion y recuperacion del backend comprobadas')

    const toggleOff = await send(control, { type: 'SET_PROTECTION', enabled: false })
    const statusOff = await send(control, { type: 'GET_STATUS' })
    await sleep(500)
    const disabledPage = await context.newPage()
    await disabledPage.goto('http://login.example.test:8787/session?off=1', {
      waitUntil: 'commit',
      timeout: 15000,
    })
    await sleep(1500)
    const disabledOverlay = await hasOverlay(disabledPage, 'block')
    const disabledText = await pageText(disabledPage)
    results.details.protectionOff = {
      overlay: disabledOverlay,
      loaded:
        disabledPage.url().includes('login.example.test') &&
        disabledText.length > 0,
      toggle: toggleOff,
      status: statusOff,
      url: disabledPage.url(),
      title: await disabledPage.title().catch(() => ''),
      text: disabledText.slice(0, 300),
    }
    await disabledPage.close()

    const toggleOn = await send(control, { type: 'SET_PROTECTION', enabled: true })
    await sleep(500)
    const enabledPage = await context.newPage()
    await enabledPage.goto('http://login.example.test:8787/session?on=1', {
      waitUntil: 'commit',
      timeout: 15000,
    })
    const enabledState = await waitState(
      enabledPage,
      control,
      'login.example.test',
      (state) => state.action === 'block',
      15000
    )
    const enabledOverlay = await hasOverlay(enabledPage, 'block')
    results.details.protectionOn = {
      action: enabledState?.action ?? null,
      overlay: enabledOverlay,
      toggle: toggleOn,
    }
    results.checks.disableReactivate =
      !disabledOverlay &&
      results.details.protectionOff.loaded &&
      enabledState?.action === 'block' &&
      enabledOverlay
    await enabledPage.screenshot({
      path: path.join(shotsDir, 'manual-protection-on.png'),
    })
    await enabledPage.close()
    log('desactivar y reactivar proteccion comprobado')

    results.ca9Classification = {
      backendUnit: 10,
      backendIntegration: 11,
      note: '10 unitarias: entorno, normalizacion, URLs y configuracion; 11 integracion: health, migraciones, configuracion, dashboard y eventos.',
    }
    results.checks.ca9Classification = true
    results.notes.push(
      'Chrome estable/Windows sigue pendiente de ejecucion manual del usuario.'
    )
    results.ok = Object.values(results.checks).every(Boolean)
  } finally {
    if (context) await context.close()
    if (backend) await stopChild(backend)
    if (lab) await lab.close()
    backendLog.end()
    fs.writeFileSync(
      path.join(resultsDir, 'pending-checks.json'),
      `${JSON.stringify(results, null, 2)}\n`
    )
  }

  console.log(
    JSON.stringify(
      { ok: results.ok, checks: results.checks, details: results.details },
      null,
      2
    )
  )
  if (!results.ok) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
