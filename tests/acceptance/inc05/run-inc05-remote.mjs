import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { startLab } from '../p6/lab-server.mjs'
import {
  ACCEPTANCE_DATABASE,
  waitForAcceptanceBackend,
} from '../backend-health.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const backendDir = path.join(repoRoot, 'backend')
const extPath = path.join(repoRoot, 'apps/extension/.output/chrome-mv3')
const resultsDir = path.join(repoRoot, '.run/inc05')
const resultsFile = path.join(resultsDir, 'inc05-remote-results.json')
const shotsDir = path.join(resultsDir, 'screenshots')
const backendBase = 'http://127.0.0.1:8000'
const deadApi = 'http://127.0.0.1:9'
const cs01Url =
  'https://paypal-secure-verification.example.tk:8443/account/login/verify/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const cs02Url =
  'http://secure---login.paypal.verify.account.example.tk:8787/resume-dedup'

const results = {
  startedAt: new Date().toISOString(),
  environment: {},
  checks: [],
  details: {},
  ok: false,
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function check(name, condition, details = {}) {
  const entry = { name, ok: Boolean(condition), ...details }
  results.checks.push(entry)
  console.log(`${entry.ok ? 'PASS' : 'FAIL'} ${name}`)
  return entry.ok
}

async function waitFor(predicate, timeoutMs = 15000, intervalMs = 200) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      if (await predicate()) return true
    } catch {
      void 0
    }
    await sleep(intervalMs)
  }
  return false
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

async function stopChild(child, timeoutMs = 6000) {
  if (!child || child.exitCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    sleep(timeoutMs),
  ])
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

async function remoteConfiguration() {
  return api('/api/configuration')
}

async function fetchEvents() {
  const body = await api('/api/events?pageSize=100&sortBy=occurredAt&sortOrder=desc')
  return body.items ?? []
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

function send(control, message) {
  return control.evaluate(
    (payload) => chrome.runtime.sendMessage(payload),
    message
  )
}

async function configure(control) {
  await control.evaluate(async (apiBaseUrl) => {
    const stored = await chrome.storage.local.get('wgConfig')
    await chrome.storage.local.set({
      wgConfig: {
        ...(stored.wgConfig ?? {}),
        apiBaseUrl,
        dashboardUrl: 'http://localhost:5173',
        protectionEnabled: true,
      },
      wgEventQueue: [],
      wgDiag: [],
    })
    await chrome.storage.local.remove('wgEngineConfig')
    await chrome.storage.session.clear()
  }, backendBase)
  await sleep(150)
  await send(control, { type: 'REFRESH_CONFIG' })
  await send(control, { type: 'SET_PROTECTION', enabled: true })
  await sleep(800)
}

async function setApiBase(control, apiBaseUrl, enabled) {
  await control.evaluate(
    async ({ base, protectionEnabled }) => {
      const stored = await chrome.storage.local.get('wgConfig')
      await chrome.storage.local.set({
        wgConfig: {
          ...(stored.wgConfig ?? {}),
          apiBaseUrl: base,
          protectionEnabled,
        },
      })
    },
    { base: apiBaseUrl, protectionEnabled: enabled }
  )
  await sleep(250)
}

async function setProtection(control, enabled) {
  const response = await send(control, { type: 'SET_PROTECTION', enabled })
  await sleep(enabled ? 800 : 500)
  return response
}

async function getStatus(control) {
  return send(control, { type: 'GET_STATUS' })
}

async function getRules(control) {
  return control.evaluate(() =>
    chrome.declarativeNetRequest.getDynamicRules()
  )
}

async function getQueueSize(control) {
  return control.evaluate(async () => {
    const stored = await chrome.storage.local.get('wgEventQueue')
    return Array.isArray(stored.wgEventQueue) ? stored.wgEventQueue.length : 0
  })
}

async function clearQueue(control) {
  await control.evaluate(() => chrome.storage.local.set({ wgEventQueue: [] }))
}

async function readPage(page) {
  return page.evaluate(() => {
    const overlay = document.querySelector('[data-webguard-overlay]')
    return {
      url: location.href,
      title: document.title,
      overlay: overlay?.getAttribute('data-webguard-overlay') ?? null,
      visibility: getComputedStyle(document.documentElement).visibility,
      text: (document.body?.innerText ?? '').slice(0, 160),
    }
  })
}

function isBlockedState(state) {
  return (
    state.url.includes('/warning.html') ||
    state.url.includes('/blocked.html') ||
    state.overlay === 'warn' ||
    state.overlay === 'block'
  )
}

async function gotoPage(context, url, settleMs = 1900) {
  const page = await context.newPage()
  await page.goto(url, { waitUntil: 'commit', timeout: 15000 }).catch(() => null)
  await sleep(settleMs)
  return page
}

async function screenshot(page, name) {
  await page
    .screenshot({ path: path.join(shotsDir, name), fullPage: true })
    .catch(() => undefined)
}

async function main() {
  if (!fs.existsSync(extPath)) {
    throw new Error(`No existe la extension compilada en ${extPath}`)
  }
  fs.mkdirSync(shotsDir, { recursive: true })
  const logStream = fs.createWriteStream(
    path.join(resultsDir, 'remote-backend.log')
  )
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webguard-inc05-remote-'))
  let lab
  let backend
  let context
  let control

  try {
    lab = await startLab()
    backend = startBackend(logStream)
    const health = await waitForAcceptanceBackend(backendBase)
    if (health.databaseName !== ACCEPTANCE_DATABASE) {
      throw new Error(`Base inesperada: ${health.databaseName}`)
    }
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      channel: 'chromium',
      ignoreHTTPSErrors: true,
      args: [
        `--disable-extensions-except=${extPath}`,
        `--load-extension=${extPath}`,
        '--no-sandbox',
        '--ignore-certificate-errors',
        `--host-resolver-rules=${lab.hostResolverRules}`,
      ],
    })
    const opened = await openControl(context)
    control = opened.control
    results.environment = {
      extensionId: opened.extensionId,
      browserVersion: context.browser()?.version(),
      backendDatabase: health.databaseName,
      backendBase,
    }
    await sleep(1000)
    await configure(control)

    const baselineConfig = await remoteConfiguration()
    const baselineStatus = await getStatus(control)
    check(
      'global activa, pausa local desactivada y proteccion efectiva activa',
      baselineConfig.protectionEnabled === true &&
        baselineStatus.remoteDisabled === false &&
        baselineStatus.localPause === false &&
        baselineStatus.protectionEnabled === true,
      { baselineConfig, baselineStatus }
    )

    const remoteBeforePause = await remoteConfiguration()
    await setProtection(control, false)
    const remoteAfterPause = await remoteConfiguration()
    check(
      'la pausa local no modifica la configuracion global del backend',
      remoteAfterPause.protectionEnabled ===
        remoteBeforePause.protectionEnabled &&
        remoteAfterPause.version === remoteBeforePause.version,
      { before: remoteBeforePause, after: remoteAfterPause }
    )

    const pausedConfig = await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ sensitivity: 'high' }),
    })
    const refreshWhilePaused = await send(control, {
      type: 'REFRESH_CONFIG',
    })
    const statusAfterRefresh = await getStatus(control)
    const rulesAfterRefresh = await getRules(control)
    check(
      'una actualizacion remota no anula la pausa local',
      pausedConfig.sensitivity === 'high' &&
        refreshWhilePaused.ok === true &&
        statusAfterRefresh.localPause === true &&
        statusAfterRefresh.remoteDisabled === false &&
        statusAfterRefresh.protectionEnabled === false &&
        statusAfterRefresh.sensitivity === 'high' &&
        rulesAfterRefresh.length === 0,
      {
        pausedConfig,
        refreshWhilePaused,
        statusAfterRefresh,
        rules: rulesAfterRefresh,
      }
    )

    const pausedPage = await gotoPage(context, cs02Url)
    const pausedPageState = await readPage(pausedPage)
    await screenshot(pausedPage, 'remote-paused-cs02.png')
    check(
      'la pagina abierta durante la pausa no se bloquea tras refrescar configuracion',
      !isBlockedState(pausedPageState) &&
        pausedPageState.visibility === 'visible',
      { state: pausedPageState }
    )
    await pausedPage.close()

    await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ sensitivity: 'balanced' }),
    })

    const raceRuns = []
    for (let i = 0; i < 3; i += 1) {
      await setProtection(control, true)
      await clearQueue(control)
      const refresh = send(control, { type: 'REFRESH_CONFIG' })
      const pause = send(control, { type: 'SET_PROTECTION', enabled: false })
      await Promise.all([refresh, pause])
      await sleep(900)
      raceRuns.push({
        i,
        status: await getStatus(control),
        rules: await getRules(control),
      })
    }
    check(
      'refresco remoto concurrente con pausa mantiene pausa local y DNR desactivado',
      raceRuns.every(
        (run) =>
          run.status.localPause === true &&
          run.status.protectionEnabled === false &&
          run.rules.length === 0
      ),
      { runs: raceRuns }
    )

    await setProtection(control, true)
    await clearQueue(control)
    await setApiBase(control, deadApi, true)
    const offlinePage = await gotoPage(context, cs01Url, 2300)
    const offlineQueued = await waitFor(
      async () => (await getQueueSize(control)) > 0,
      10000
    )
    const offlineQueueSize = await getQueueSize(control)
    const offlineState = await readPage(offlinePage)
    const offlineWarned =
      offlineState.url.includes('/warning.html') ||
      offlineState.overlay === 'warn'
    check(
      'se genera un evento pendiente con la API no disponible',
      offlineQueued &&
        offlineQueueSize > 0 &&
        offlineWarned &&
        offlineState.visibility === 'visible',
      { queueSize: offlineQueueSize, state: offlineState }
    )
    await offlinePage.close()

    await setProtection(control, false)
    await setApiBase(control, backendBase, false)
    await send(control, { type: 'REFRESH_CONFIG' })
    const syncWhilePaused = await send(control, { type: 'SYNC_NOW' })
    const synced = await waitFor(async () => {
      const items = await fetchEvents()
      return items.some(
        (item) =>
          item.domain === 'paypal-secure-verification.example.tk' &&
          item.path.includes('/account/login/verify/')
      )
    }, 12000)
    const queueAfterPausedSync = await getQueueSize(control)
    const statusAfterPausedSync = await getStatus(control)
    check(
      'los eventos pendientes se sincronizan durante la pausa',
      synced &&
        queueAfterPausedSync === 0 &&
        statusAfterPausedSync.localPause === true &&
        statusAfterPausedSync.protectionEnabled === false,
      {
        syncWhilePaused,
        synced,
        queueSize: queueAfterPausedSync,
        status: statusAfterPausedSync,
      }
    )

    await clearQueue(control)
    const pauseForResume = await setProtection(control, false)
    const resumePage = await gotoPage(context, cs02Url, 2100)
    await resumePage.bringToFront()
    const resumeBefore = await readPage(resumePage)
    const resumeResponse = await send(control, {
      type: 'SET_PROTECTION',
      enabled: true,
    })
    const resumeReachedBlocked = await waitFor(async () => {
      const state = await readPage(resumePage)
      return isBlockedState(state)
    }, 12000)
    const resumeAfter = await readPage(resumePage)
    await screenshot(resumePage, 'remote-resume-cs02.png')
    await send(control, { type: 'SYNC_NOW' })
    const resumeEventSeen = await waitFor(async () => {
      const items = await fetchEvents()
      return items.some(
        (item) =>
          item.domain === 'secure---login.paypal.verify.account.example.tk' &&
          item.path.includes('/resume-dedup')
      )
    }, 12000)
    await sleep(1800)
    const resumeEvents = (await fetchEvents()).filter(
      (item) =>
        item.domain === 'secure---login.paypal.verify.account.example.tk' &&
        item.path.includes('/resume-dedup')
    )
    check(
      'la reactivacion bloquea la pagina abierta sin duplicar eventos',
      pauseForResume.protectionEnabled === false &&
        !isBlockedState(resumeBefore) &&
        resumeResponse.protectionEnabled === true &&
        resumeReachedBlocked &&
        isBlockedState(resumeAfter) &&
        resumeEventSeen &&
        resumeEvents.length === 1,
      {
        pauseForResume,
        before: resumeBefore,
        resumeResponse,
        after: resumeAfter,
        events: resumeEvents.map((item) => ({
          id: item.id,
          path: item.path,
          revision: item.revision,
        })),
      }
    )
    await resumePage.close()

    const finalStatus = await getStatus(control)
    check(
      'estado final activo con pausa local desactivada',
      finalStatus.localPause === false &&
        finalStatus.remoteDisabled === false &&
        finalStatus.protectionEnabled === true,
      { status: finalStatus }
    )

    results.ok = results.checks.every((entry) => entry.ok)
  } catch (error) {
    results.fatalError = String(error?.stack || error)
    console.error(error)
  } finally {
    if (context) await context.close().catch(() => undefined)
    if (backend) await stopChild(backend)
    if (lab) await lab.close().catch(() => undefined)
    logStream.end()
    results.finishedAt = new Date().toISOString()
    fs.writeFileSync(resultsFile, JSON.stringify(results, null, 2))
    console.log(`Resultados en ${resultsFile}`)
    if (!results.ok) process.exitCode = 1
  }
}

await main()
