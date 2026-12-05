import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { startServer, HTTP_PORT, HTTPS_PORT } from './server.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const extPath = path.join(repoRoot, 'apps/extension/.output/chrome-mv3')
const resultsDir = path.join(here, 'results')
const shotsDir = path.join(resultsDir, 'screenshots')

const results = {
  startedAt: new Date().toISOString(),
  environment: {},
  tests: {},
  notes: [],
}

function log(message) {
  console.log(message)
  results.notes.push(message)
}

async function main() {
  fs.mkdirSync(shotsDir, { recursive: true })
  if (!fs.existsSync(extPath)) {
    throw new Error(`No existe la extension compilada en ${extPath}. Ejecuta wxt build.`)
  }
  const server = await startServer()
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webguard-p1-'))

  const hostRules = [
    'url-block.test',
    'warn.test',
    'dnr-blocked.test',
    'dom-block.test',
    'legit.test',
  ].map((host) => `MAP ${host} 127.0.0.1`).join(', ')

  const context = await chromium.launchPersistentContext(profile, {
    headless: true,
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${extPath}`,
      `--load-extension=${extPath}`,
      '--no-sandbox',
      '--ignore-certificate-errors',
      `--host-resolver-rules=${hostRules}`,
    ],
  })

  try {
    let worker = context.serviceWorkers()[0]
    if (!worker) {
      worker = await context.waitForEvent('serviceworker', { timeout: 15000 })
    }
    const extId = new URL(worker.url()).host
    log(`Extension cargada: ${extId}`)
    results.environment = {
      browserVersion: context.browser()?.version(),
      extensionId: extId,
      httpPort: HTTP_PORT,
      httpsPort: HTTPS_PORT,
      headless: true,
      channel: 'chromium',
    }

    const control = await context.newPage()
    await control.goto(`chrome-extension://${extId}/popup.html`)

    const getDiag = () =>
      control.evaluate(async () => {
        const stored = await chrome.storage.local.get('wgDiag')
        return stored.wgDiag ?? []
      })
    const resetDiag = () =>
      control.evaluate(() => chrome.storage.local.set({ wgDiag: [] }))
    const setProtection = (enabled) =>
      control.evaluate((value) => chrome.runtime.sendMessage({ type: 'SET_PROTECTION', enabled: value }), enabled)
    const getRules = () =>
      control.evaluate(async () => {
        const rules = await chrome.declarativeNetRequest.getDynamicRules()
        return rules.map((rule) => ({ id: rule.id, action: rule.action, condition: rule.condition }))
      })
    const getSession = () =>
      control.evaluate(async () => {
        const all = await chrome.storage.session.get(null)
        return Object.keys(all)
      })

    const mark = () => ({ r: server.requests.length, e: server.executed.length })
    const since = (m) => ({
      requests: server.requests.slice(m.r),
      executed: server.executed.slice(m.e),
    })

    async function nav(url, waitUntil = 'commit', timeout = 8000) {
      const page = await context.newPage()
      const start = Date.now()
      let error = null
      try {
        await page.goto(url, { waitUntil, timeout })
      } catch (error_) {
        error = String(error_.message || error_).split('\n')[0]
      }
      return { page, error, ms: Date.now() - start }
    }

    async function closePage(page) {
      try {
        await page.close()
      } catch {
        // ignore
      }
    }

    // T1 -------------------------------------------------------------------
    {
      const iterations = 10
      const runs = []
      for (let i = 1; i <= iterations; i += 1) {
        const m = mark()
        const { page, error, ms } = await nav(`http://url-block.test:${HTTP_PORT}/t1?i=${i}`)
        await page.waitForTimeout(400)
        const finalUrl = page.url()
        const seen = since(m)
        runs.push({
          i,
          ms,
          error,
          finalUrl,
          preempted: finalUrl.includes('blocked.html'),
          requestSeen: seen.requests.some((r) => r.host === 'url-block.test'),
          targetScriptExecuted: seen.executed.some((e) => e.host === 'url-block.test'),
        })
        await closePage(page)
      }
      const slowM = mark()
      const slow = await nav(`http://url-block.test:${HTTP_PORT}/slow?ms=1500`)
      await slow.page.waitForTimeout(600)
      const slowUrl = slow.page.url()
      const slowSeen = since(slowM)
      await closePage(slow.page)
      results.tests.T1 = {
        description: 'webNavigation.onBeforeNavigate + tabs.update a blocked.html',
        runs,
        summary: {
          total: runs.length,
          preempted: runs.filter((r) => r.preempted).length,
          requestSeen: runs.filter((r) => r.requestSeen).length,
          targetScriptExecuted: runs.filter((r) => r.targetScriptExecuted).length,
        },
        slow: {
          finalUrl: slowUrl,
          preempted: slowUrl.includes('blocked.html'),
          requestSeen: slowSeen.requests.some((r) => r.host === 'url-block.test'),
          targetScriptExecuted: slowSeen.executed.some((e) => e.host === 'url-block.test'),
          ms: slow.ms,
        },
        diag: (await getDiag()).filter((entry) => entry.type === 'preempt').slice(-12),
      }
    }

    await resetDiag()

    // T2 -------------------------------------------------------------------
    {
      const m = mark()
      const { page, error, ms } = await nav(`http://dnr-blocked.test:${HTTP_PORT}/t2`)
      await page.waitForTimeout(500)
      const finalUrl = page.url()
      const seen = since(m)
      await page.screenshot({ path: path.join(shotsDir, 't2-dnr.png') })
      await closePage(page)
      results.tests.T2 = {
        description: 'Regla DNR dinamica con redirect a blocked.html',
        finalUrl,
        error,
        ms,
        requestSeen: seen.requests.some((r) => r.host === 'dnr-blocked.test'),
        targetScriptExecuted: seen.executed.some((e) => e.host === 'dnr-blocked.test'),
        redirectedToExtension: finalUrl.includes('blocked.html') && finalUrl.includes('reason=dnr'),
        rules: await getRules(),
      }
    }

    await resetDiag()

    // T3 -------------------------------------------------------------------
    {
      const m = mark()
      const { page, error, ms } = await nav(`http://dom-block.test:${HTTP_PORT}/login`, 'commit', 8000)
      await page.waitForTimeout(1500)
      const state = await page.evaluate(() => ({
        overlay: Boolean(document.querySelector('[data-webguard-block]')),
        passwordInputs: document.querySelectorAll('input[type="password"]').length,
        visibility: getComputedStyle(document.documentElement).visibility,
        bodyText: (document.body?.innerText ?? '').slice(0, 120),
      })).catch((error_) => ({ evaluateError: String(error_) }))
      const seen = since(m)
      await page.screenshot({ path: path.join(shotsDir, 't3-dom-block.png') })
      await closePage(page)

      const recM = mark()
      const recover = await nav(`http://dom-block.test:${HTTP_PORT}/plain`, 'commit', 8000)
      await recover.page.waitForTimeout(5000)
      const recoverState = await recover.page.evaluate(() => ({
        overlay: Boolean(document.querySelector('[data-webguard-block]')),
        visibility: getComputedStyle(document.documentElement).visibility,
        h1: document.querySelector('h1')?.textContent ?? null,
      })).catch((error_) => ({ evaluateError: String(error_) }))
      const recSeen = since(recM)
      await recover.page.screenshot({ path: path.join(shotsDir, 't3-recover.png') })
      await closePage(recover.page)

      results.tests.T3 = {
        description: 'Content script document_start: ocultar, inspeccionar y bloquear; recuperar si no hay senal',
        block: {
          error,
          ms,
          ...state,
          requestSeen: seen.requests.some((r) => r.host === 'dom-block.test'),
          targetScriptExecuted: seen.executed.some((e) => e.host === 'dom-block.test'),
        },
        recovery: {
          ...recoverState,
          requestSeen: recSeen.requests.some((r) => r.host === 'dom-block.test'),
        },
        diag: (await getDiag()).filter((entry) => entry.type.startsWith('dom-')),
      }
    }

    await resetDiag()

    // T4 -------------------------------------------------------------------
    {
      const m = mark()
      const { page, error } = await nav(`http://warn.test:${HTTP_PORT}/t4`, 'commit', 8000)
      await page.waitForTimeout(800)
      const warningUrl = page.url()
      const warningVisible = await page.locator('#wg-continue').count().catch(() => 0)
      let continueError = null
      if (warningVisible > 0) {
        try {
          await page.click('#wg-continue')
          await page.waitForURL(`http://warn.test:${HTTP_PORT}/t4`, { timeout: 8000 })
        } catch (error_) {
          continueError = String(error_.message || error_).split('\n')[0]
        }
      }
      const afterContinueUrl = page.url()
      const seen = since(m)
      await page.screenshot({ path: path.join(shotsDir, 't4-warning-after-continue.png') })
      const authKeysAfter = await getSession()
      await closePage(page)

      const again = await nav(`http://warn.test:${HTTP_PORT}/t4?again=1`, 'commit', 8000)
      await again.page.waitForTimeout(700)
      const againUrl = again.page.url()
      await closePage(again.page)

      const closeM = await nav(`http://warn.test:${HTTP_PORT}/t4?close=1`, 'commit', 8000)
      await closeM.page.waitForTimeout(700)
      const navKeysBeforeClose = await getSession()
      const navId = new URL(closeM.page.url()).searchParams.get('navigationId')
      await closePage(closeM.page)
      await control.waitForTimeout(500)
      const navKeysAfterClose = await getSession()

      results.tests.T4 = {
        description: 'Intersticial de advertencia, autorizacion temporal, reaparicion y limpieza al cerrar pestana',
        warningUrl,
        warningVisible: warningVisible > 0,
        error,
        continueError,
        afterContinueUrl,
        continueLoadedTarget: afterContinueUrl.startsWith(`http://warn.test:${HTTP_PORT}/t4`),
        targetRequestSeen: seen.requests.some((r) => r.host === 'warn.test'),
        authKeysAfterContinue: authKeysAfter.filter((key) => key.startsWith('auth:')),
        secondNavigationWarned: againUrl.includes('warning.html'),
        navId,
        navKeyBeforeClose: navKeysBeforeClose.includes(`nav:${navId}`),
        navKeyAfterClose: navKeysAfterClose.includes(`nav:${navId}`),
      }
    }

    await resetDiag()

    // T5 -------------------------------------------------------------------
    {
      const marker = `marker-${Date.now()}`
      await control.evaluate(async (value) => {
        await chrome.storage.local.set({ wgMarker: value })
        await chrome.storage.session.set({ wgSessionMarker: value })
      }, marker)
      const before = {
        local: await control.evaluate(async () => (await chrome.storage.local.get('wgMarker')).wgMarker ?? null),
        session: await control.evaluate(async () => (await chrome.storage.session.get('wgSessionMarker')).wgSessionMarker ?? null),
      }

      const forcedStop = { attempted: false }
      try {
        forcedStop.attempted = true
        const cdp = await context.browser().newBrowserCDPSession()
        const targets = await cdp.send('Target.getTargets')
        const swTarget = targets.targetInfos.find(
          (info) => info.type === 'service_worker' && info.url.includes(extId)
        )
        if (!swTarget) {
          forcedStop.result = 'service-worker-target-not-found'
        } else {
          forcedStop.targetId = swTarget.targetId
          await cdp.send('Target.closeTarget', { targetId: swTarget.targetId })
          forcedStop.result = 'closed-target'
          await control.waitForTimeout(1000)
        }
        await cdp.detach().catch(() => {})
      } catch (error_) {
        forcedStop.error = String(error_.message || error_).split('\n')[0]
      }

      const wakeResult = await control
        .evaluate(() =>
          chrome.runtime
            .sendMessage({ type: 'GET_CONFIG' })
            .then(() => 'ok')
            .catch((error) => String(error))
        )
        .catch((error) => String(error))

      const after = {
        local: await control.evaluate(async () => (await chrome.storage.local.get('wgMarker')).wgMarker ?? null),
        session: await control.evaluate(async () => (await chrome.storage.session.get('wgSessionMarker')).wgSessionMarker ?? null),
      }

      const blockM = mark()
      const block = await nav(`http://url-block.test:${HTTP_PORT}/t5-after-stop`, 'commit', 8000)
      await block.page.waitForTimeout(500)
      const blockUrl = block.page.url()
      const blockSeen = since(blockM)
      await closePage(block.page)

      results.tests.T5 = {
        description: 'Detencion del service worker, reactivacion y persistencia de estado',
        marker,
        before,
        after,
        forcedStop,
        wakeResult,
        localPersisted: before.local === marker && after.local === marker,
        sessionSurvivesWorkerStop: after.session === marker,
        blockingAfterStop: {
          finalUrl: blockUrl,
          preempted: blockUrl.includes('blocked.html'),
          requestSeen: blockSeen.requests.some((r) => r.host === 'url-block.test'),
        },
      }
    }

    await resetDiag()

    // T6 -------------------------------------------------------------------
    {
      const cases = {}
      const chromePage = await nav('chrome://version', 'domcontentloaded', 8000)
      cases.chromeInternal = {
        finalUrl: chromePage.page.url(),
        error: chromePage.error,
        loaded: chromePage.page.url().startsWith('chrome://'),
      }
      await closePage(chromePage.page)

      const filePath = path.join(resultsDir, 'file-fixture.html')
      fs.writeFileSync(
        filePath,
        '<!doctype html><html><body><h1>file fixture</h1><form><input type="password"></form></body></html>'
      )
      const filePage = await nav(`file://${filePath}`, 'domcontentloaded', 8000)
      await filePage.page.waitForTimeout(500)
      cases.file = {
        finalUrl: filePage.page.url(),
        error: filePage.error,
        overlay: await filePage.page
          .evaluate(() => Boolean(document.querySelector('[data-webguard-block]')))
          .catch(() => null),
      }
      await closePage(filePage.page)

      const viewSource = await nav(`view-source:http://url-block.test:${HTTP_PORT}/t6`, 'commit', 8000)
      await viewSource.page.waitForTimeout(400)
      cases.viewSource = {
        finalUrl: viewSource.page.url(),
        error: viewSource.error,
        blocked: viewSource.page.url().includes('blocked.html'),
      }
      await closePage(viewSource.page)

      const dataPage = await nav('data:text/html,<h1>data fixture</h1>', 'domcontentloaded', 8000)
      await dataPage.page.waitForTimeout(300)
      cases.dataUrl = {
        finalUrl: dataPage.page.url(),
        error: dataPage.error,
      }
      await closePage(dataPage.page)

      const iframeM = mark()
      const iframePage = await nav(`http://legit.test:${HTTP_PORT}/iframe?to=http://dom-block.test:${HTTP_PORT}/login`, 'domcontentloaded', 8000)
      await iframePage.page.waitForTimeout(2500)
      const iframeSeen = since(iframeM)
      cases.iframe = {
        finalUrl: iframePage.page.url(),
        error: iframePage.error,
        topLoaded: iframePage.page.url().startsWith('http://legit.test'),
        childRequestSeen: iframeSeen.requests.some((r) => r.host === 'dom-block.test'),
        childScriptExecuted: iframeSeen.executed.some((e) => e.host === 'dom-block.test'),
        childBlockedByContentScript: iframeSeen.executed.every((e) => e.host !== 'dom-block.test'),
      }
      await iframePage.page.screenshot({ path: path.join(shotsDir, 't6-iframe.png') })
      await closePage(iframePage.page)

      const diag = await getDiag()
      cases.contentScriptOnChromeInternal = diag.some(
        (entry) => entry.type === 'dom-seen' && String(entry.url).startsWith('chrome://')
      )

      results.tests.T6 = {
        description: 'Cobertura de esquemas y frames',
        cases,
      }
    }

    await resetDiag()

    // Complementaria: pausa, reactivacion y reglas DNR -----------------------
    {
      await setProtection(false)
      const rulesOff = await getRules()
      const pauseM = mark()
      const pause = await nav(`http://url-block.test:${HTTP_PORT}/paused`, 'commit', 8000)
      await pause.page.waitForTimeout(600)
      const pauseUrl = pause.page.url()
      const pauseSeen = since(pauseM)
      await closePage(pause.page)

      const dnrPauseM = mark()
      const dnrPause = await nav(`http://dnr-blocked.test:${HTTP_PORT}/paused-dnr`, 'commit', 8000)
      await dnrPause.page.waitForTimeout(600)
      const dnrPauseUrl = dnrPause.page.url()
      const dnrPauseSeen = since(dnrPauseM)
      await closePage(dnrPause.page)

      await setProtection(true)
      const rulesOn = await getRules()
      const resumeM = mark()
      const resume = await nav(`http://url-block.test:${HTTP_PORT}/resumed`, 'commit', 8000)
      await resume.page.waitForTimeout(500)
      const resumeUrl = resume.page.url()
      const resumeSeen = since(resumeM)
      await closePage(resume.page)

      results.tests.T7 = {
        description: 'Complementaria: pausa local, eliminacion de regla DNR y reactivacion',
        paused: {
          rules: rulesOff,
          finalUrl: pauseUrl,
          notPreempted: !pauseUrl.includes('blocked.html'),
          requestSeen: pauseSeen.requests.some((r) => r.host === 'url-block.test'),
          executed: pauseSeen.executed.some((e) => e.host === 'url-block.test'),
          dnrFinalUrl: dnrPauseUrl,
          dnrRequestSeen: dnrPauseSeen.requests.some((r) => r.host === 'dnr-blocked.test'),
          dnrExecuted: dnrPauseSeen.executed.some((e) => e.host === 'dnr-blocked.test'),
        },
        resumed: {
          rules: rulesOn,
          finalUrl: resumeUrl,
          preempted: resumeUrl.includes('blocked.html'),
          requestSeen: resumeSeen.requests.some((r) => r.host === 'url-block.test'),
        },
      }

      await setProtection(true)
    }

    results.finishedAt = new Date().toISOString()
  } finally {
    await context.close().catch(() => {})
    server.close()
  }

  fs.writeFileSync(path.join(resultsDir, 'spike-results.json'), JSON.stringify(results, null, 2))
  console.log(`Resultados en ${path.join(resultsDir, 'spike-results.json')}`)
}

main().catch((error) => {
  results.fatalError = String(error?.stack || error)
  results.finishedAt = new Date().toISOString()
  fs.mkdirSync(resultsDir, { recursive: true })
  fs.writeFileSync(path.join(resultsDir, 'spike-results.json'), JSON.stringify(results, null, 2))
  console.error(error)
  process.exitCode = 1
})
