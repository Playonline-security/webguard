import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import {
  definitions,
  hostResolverRules,
  startLab,
} from '../p6/lab-server.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const extPath = path.join(repoRoot, 'apps/extension/.output/chrome-mv3')
const resultsDir = path.join(repoRoot, '.run/inc05')
const resultsFile = path.join(resultsDir, 'inc05-results.json')
const shotsDir = path.join(resultsDir, 'screenshots')
const deadApi = 'http://127.0.0.1:9'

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

function caseById(id) {
  const testCase = definitions.cases.find((item) => item.id === id)
  if (!testCase) throw new Error(`Escenario no encontrado: ${id}`)
  return testCase
}

function check(name, condition, details = {}) {
  const entry = { name, ok: Boolean(condition), ...details }
  results.checks.push(entry)
  console.log(`${entry.ok ? 'PASS' : 'FAIL'} ${name}`)
  return entry.ok
}

async function waitFor(predicate, timeoutMs = 10000, intervalMs = 150) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      if (await predicate()) return true
    } catch {
      // La navegacion puede cambiar de contexto durante la espera.
    }
    await sleep(intervalMs)
  }
  return false
}

async function ensureLab() {
  try {
    return { lab: await startLab(), ownsLab: true }
  } catch (error) {
    if (error?.code !== 'EADDRINUSE') throw error
    return { lab: null, ownsLab: false }
  }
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
        dashboardUrl: apiBaseUrl,
        protectionEnabled: true,
      },
      wgEventQueue: [],
      wgDiag: [],
    })
    await chrome.storage.local.remove('wgEngineConfig')
    await chrome.storage.session.clear()
  }, deadApi)
  await sleep(150)
  await send(control, { type: 'SET_PROTECTION', enabled: true })
  await sleep(400)
}

async function setProtection(control, enabled) {
  const response = await send(control, { type: 'SET_PROTECTION', enabled })
  await sleep(enabled ? 600 : 350)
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
  await control.evaluate(() =>
    chrome.storage.local.set({ wgEventQueue: [] })
  )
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

async function gotoPage(context, url, settleMs = 1800) {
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

async function restartServiceWorker(context, extensionId) {
  const cdp = await context.browser().newBrowserCDPSession()
  try {
    const targets = await cdp.send('Target.getTargets')
    const target = targets.targetInfos.find(
      (item) =>
        item.type === 'service_worker' && item.url.includes(extensionId)
    )
    if (target) {
      await cdp.send('Target.closeTarget', { targetId: target.targetId })
    }
  } finally {
    await cdp.detach().catch(() => undefined)
  }
}

async function main() {
  if (!fs.existsSync(extPath)) {
    throw new Error(`No existe la extension compilada en ${extPath}`)
  }
  fs.mkdirSync(shotsDir, { recursive: true })

  const { lab, ownsLab } = await ensureLab()
  const resolverRules = lab?.hostResolverRules ?? hostResolverRules()
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webguard-inc05-'))
  let context
  let control

  try {
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      channel: 'chromium',
      ignoreHTTPSErrors: true,
      args: [
        `--disable-extensions-except=${extPath}`,
        `--load-extension=${extPath}`,
        '--no-sandbox',
        '--ignore-certificate-errors',
        `--host-resolver-rules=${resolverRules}`,
      ],
    })
    const opened = await openControl(context)
    control = opened.control
    const extensionId = opened.extensionId
    results.environment = {
      extensionId,
      browserVersion: context.browser()?.version(),
      labStartedByHarness: ownsLab,
      apiBaseUrl: deadApi,
    }

    await sleep(1200)
    await configure(control)
    const initialStatus = await getStatus(control)
    check(
      'configuracion inicial activa',
      initialStatus.protectionEnabled === true &&
        initialStatus.localPause === false,
      { status: initialStatus }
    )

    const cs01 = caseById('CS01')
    const cs02 = caseById('CS02')
    const cs03 = caseById('CS03')
    const cs09 = caseById('CS09')
    const cl01 = caseById('CL01')
    const dnrUrl = 'http://dnr-blocked.test:8787/paused-dnr'
    const urlBlockUrl = 'http://url-block.test:8787/paused-url'

    // Linea base con la proteccion activa.
    await setProtection(control, true)
    const activeCases = [
      ['CS01', cs01, 'warn'],
      ['CS02', cs02, 'block'],
      ['DNR', { url: dnrUrl }, 'block'],
      ['URL_BLOCK', { url: urlBlockUrl }, 'block'],
    ]
    const activeDetails = {}
    for (const [id, testCase, expected] of activeCases) {
      const page = await gotoPage(context, testCase.url, 2200)
      const state = await readPage(page)
      activeDetails[id] = state
      const matched =
        expected === 'warn'
          ? state.url.includes('/warning.html') || state.overlay === 'warn'
          : state.url.includes('/blocked.html') || state.overlay === 'block'
      check(`proteccion activa mantiene ${expected} en ${id}`, matched, {
        id,
        state,
      })
      await page.close()
    }
    const activeCl01 = await gotoPage(context, cl01.url, 1800)
    const activeCl01State = await readPage(activeCl01)
    activeDetails.CL01 = activeCl01State
    check(
      'proteccion activa mantiene permitida CL01',
      !isBlockedState(activeCl01State) &&
        activeCl01State.visibility === 'visible',
      { state: activeCl01State }
    )
    await activeCl01.close()

    // Carrera pausa + navegacion sobre CS03.
    await setProtection(control, false)
    await clearQueue(control)
    const raceRuns = []
    for (let i = 0; i < 4; i += 1) {
      await setProtection(control, true)
      await clearQueue(control)
      const page = await context.newPage()
      const pause = send(control, { type: 'SET_PROTECTION', enabled: false })
      const navigation = page
        .goto(cs03.url, { waitUntil: 'commit', timeout: 15000 })
        .catch(() => null)
      await pause
      await navigation
      await sleep(2200)
      const state = await readPage(page)
      const status = await getStatus(control)
      const queueSize = await getQueueSize(control)
      raceRuns.push({ i, state, status, queueSize })
      if (i === 0) {
        await screenshot(page, 'race-paused-cs03.png')
      }
      await page.close()
    }
    check(
      'pausa concurrente con navegacion CS03 no muestra aviso ni bloqueo',
      raceRuns.every((run) => !isBlockedState(run.state)),
      { runs: raceRuns }
    )
    check(
      'pausa concurrente mantiene localPause y no encola eventos',
      raceRuns.every(
        (run) => run.status.localPause === true && run.queueSize === 0
      ),
      { runs: raceRuns }
    )

    // Matriz de navegaciones mientras la proteccion esta pausada.
    await setProtection(control, false)
    await clearQueue(control)
    const rulesPaused = await getRules(control)
    const pausedCases = [
      ['CS01', cs01],
      ['CS02', cs02],
      ['CS03', cs03],
      ['CS09', cs09],
      ['DNR', { url: dnrUrl }],
      ['URL_BLOCK', { url: urlBlockUrl }],
    ]
    const pausedDetails = {}
    for (const [id, testCase] of pausedCases) {
      const page = await gotoPage(context, testCase.url, id === 'CS09' ? 2400 : 1800)
      const state = await readPage(page)
      pausedDetails[id] = state
      await screenshot(page, `paused-${id.toLowerCase()}.png`)
      check(
        `pausa no bloquea ${id}`,
        !isBlockedState(state) && state.visibility === 'visible',
        { id, state }
      )
      await page.close()
    }
    const pausedStatus = await getStatus(control)
    const pausedQueue = await getQueueSize(control)
    check(
      'pausa elimina la regla DNR',
      rulesPaused.length === 0,
      { rules: rulesPaused }
    )
    check(
      'pausa persistente durante la matriz sin eventos nuevos',
      pausedStatus.localPause === true && pausedQueue === 0,
      { status: pausedStatus, queueSize: pausedQueue }
    )

    // Pausa limpia un overlay DOM ya visible y restaura el documento.
    await setProtection(control, true)
    const domPage = await gotoPage(
      context,
      'http://dom-block.test:8787/__form?action=/collect&method=post',
      2600
    )
    const domBeforePause = await readPage(domPage)
    await screenshot(domPage, 'dom-before-pause.png')
    await setProtection(control, false)
    const domAfterPause = await readPage(domPage)
    await screenshot(domPage, 'dom-after-pause.png')
    check(
      'pausa retira overlay DOM existente y revela el documento',
      domBeforePause.overlay === 'block' &&
        domAfterPause.overlay === null &&
        domAfterPause.visibility === 'visible',
      { before: domBeforePause, after: domAfterPause }
    )
    await domPage.close()

    // Reactivacion sobre pagina abierta: CS02, CS03 y CL01.
    async function resumeCase(id, testCase, expectBlocked) {
      await setProtection(control, false)
      await clearQueue(control)
      const page = await gotoPage(context, testCase.url, 1900)
      await page.bringToFront()
      const before = await readPage(page)
      const response = await send(control, {
        type: 'SET_PROTECTION',
        enabled: true,
      })
      const reachedExpected = await waitFor(async () => {
        const state = await readPage(page)
        return expectBlocked
          ? isBlockedState(state)
          : !isBlockedState(state) && state.visibility === 'visible'
      }, 12000)
      const after = await readPage(page)
      await screenshot(page, `resume-${id.toLowerCase()}.png`)
      const status = await getStatus(control)
      await page.close()
      return { before, after, response, status, reachedExpected }
    }

    const resumeCs02 = await resumeCase('CS02', cs02, true)
    check(
      'reactivacion bloquea CS02 abierta durante la pausa',
      !isBlockedState(resumeCs02.before) &&
        resumeCs02.reachedExpected &&
        isBlockedState(resumeCs02.after) &&
        resumeCs02.status.localPause === false,
      resumeCs02
    )

    const resumeCs03 = await resumeCase('CS03', cs03, true)
    check(
      'reactivacion bloquea CS03 abierta durante la pausa',
      !isBlockedState(resumeCs03.before) &&
        resumeCs03.reachedExpected &&
        isBlockedState(resumeCs03.after) &&
        resumeCs03.status.localPause === false,
      resumeCs03
    )

    const resumeCl01 = await resumeCase('CL01', cl01, false)
    check(
      'reactivacion mantiene permitida CL01 abierta durante la pausa',
      !isBlockedState(resumeCl01.before) &&
        resumeCl01.reachedExpected &&
        !isBlockedState(resumeCl01.after) &&
        resumeCl01.after.url === cl01.url &&
        resumeCl01.status.localPause === false,
      resumeCl01
    )

    const rulesEnabled = await getRules(control)
    check(
      'reactivacion restaura la regla DNR',
      rulesEnabled.length === 1,
      { rules: rulesEnabled }
    )

    // Persistencia localPause tras reinicio del service worker.
    await setProtection(control, false)
    await restartServiceWorker(context, extensionId)
    await control
      .evaluate(() => chrome.runtime.sendMessage({ type: 'GET_CONFIG' }))
      .catch(() => undefined)
    await sleep(1000)
    const statusAfterRestart = await getStatus(control)
    const afterRestartPage = await gotoPage(context, cs02.url, 1900)
    const afterRestartState = await readPage(afterRestartPage)
    await screenshot(afterRestartPage, 'paused-after-sw-restart-cs02.png')
    await afterRestartPage.close()
    check(
      'pausa persiste tras reinicio del service worker y no bloquea CS02',
      statusAfterRestart.localPause === true &&
        !isBlockedState(afterRestartState),
      { status: statusAfterRestart, state: afterRestartState }
    )

    await setProtection(control, true)
    results.ok = results.checks.every((entry) => entry.ok)
  } catch (error) {
    results.fatalError = String(error?.stack || error)
    console.error(error)
  } finally {
    if (context) await context.close().catch(() => undefined)
    if (ownsLab && lab) await lab.close().catch(() => undefined)
    results.finishedAt = new Date().toISOString()
    fs.writeFileSync(resultsFile, JSON.stringify(results, null, 2))
    console.log(`Resultados en ${resultsFile}`)
    if (!results.ok) process.exitCode = 1
  }
}

await main()
