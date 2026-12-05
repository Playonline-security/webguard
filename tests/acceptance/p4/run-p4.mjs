import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { startServer, HTTP_PORT } from '../blocking/server.mjs'
import { waitForAcceptanceBackend } from '../backend-health.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const backendDir = path.join(repoRoot, 'backend')
const extPath = path.join(repoRoot, 'apps/extension/.output/chrome-mv3')
const resultsDir = path.join(here, 'results')
const shotsDir = path.join(resultsDir, 'screenshots')

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForEvents(base, predicate, timeoutMs = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${base}/api/events?pageSize=100`)
      if (response.ok) {
        const body = await response.json()
        if (predicate(body.items ?? [])) return body.items
      }
    } catch {
      // reintentar
    }
    await sleep(500)
  }
  return null
}

function log(message) {
  console.log(`[p4] ${message}`)
}

async function main() {
  log('inicio')
  if (!fs.existsSync(extPath)) throw new Error('Falta la extension compilada')
  fs.mkdirSync(shotsDir, { recursive: true })
  const server = await startServer()
  const backendLog = fs.createWriteStream(path.join(resultsDir, 'backend.log'))
  log('servidor local iniciado')
  const backend = spawn(
    path.join(backendDir, '.venv/bin/python'),
    [path.join(here, 'backend-fixture.py')],
    { cwd: backendDir, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  backend.stdout.pipe(backendLog)
  backend.stderr.pipe(backendLog)
  const results = { startedAt: new Date().toISOString(), checks: {}, notes: [] }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webguard-p4-'))
  const hostRules = ['url-block.test', 'warn.test', 'dom-block.test', 'legit.test']
    .map((host) => `MAP ${host} 127.0.0.1`)
    .join(', ')
  let context
  try {
    log('esperando backend')
    await waitForAcceptanceBackend('http://127.0.0.1:8000')
    log('backend listo, lanzando chromium')
    context = await chromium.launchPersistentContext(profile, {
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
    let worker = context.serviceWorkers()[0]
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 })
    log('extension cargada')
    const extId = new URL(worker.url()).host
    const control = await context.newPage()
    await control.goto(`chrome-extension://${extId}/popup.html`)
    await control.evaluate(async () => {
      const stored = await chrome.storage.local.get('wgConfig')
      await chrome.storage.local.set({
        wgConfig: {
          ...(stored.wgConfig ?? {}),
          apiBaseUrl: 'http://127.0.0.1:8000',
          dashboardUrl: 'http://127.0.0.1:5173',
          protectionEnabled: true,
        },
      })
    })
    const refresh = () =>
      control.evaluate(() => chrome.runtime.sendMessage({ type: 'REFRESH_CONFIG' }))
    log('config refrescada')
    await refresh()

    const status = () =>
      control.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_STATUS' }))
    const tabState = () =>
      control.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_TAB_STATE' }))
    const sync = () =>
      control.evaluate(() => chrome.runtime.sendMessage({ type: 'SYNC_NOW' }))

    async function nav(url, waitUntil = 'commit') {
      const page = await context.newPage()
      let error = null
      try {
        await page.goto(url, { waitUntil, timeout: 15000 })
      } catch (error_) {
        error = String(error_.message || error_).split('\n')[0]
      }
      return { page, error }
    }

    log('caso legit')
    {
      const { page } = await nav(`http://legit.test:${HTTP_PORT}/plain`)
      await sleep(1500)
      const state = await tabState()
      results.checks.legitAllow = state.ok && state.action === 'allow'
      await page.screenshot({ path: path.join(shotsDir, 'p4-legit.png') })
      await page.close()
    }
    log('caso bloqueo url')
    {
      const { page } = await nav(`http://url-block.test:${HTTP_PORT}/t1`)
      await page.waitForURL(/blocked\.html/, { timeout: 10000 })
      results.checks.blockedPage = page.url().includes('blocked.html')
      const state = await tabState()
      results.checks.blockedState = state.action === 'block' && state.effectiveBlock === 'navigation'
      await page.screenshot({ path: path.join(shotsDir, 'p4-blocked.png') })
      await page.close()
    }
    log('caso advertencia')
    {
      const { page } = await nav(`http://warn.test:${HTTP_PORT}/t4`, 'commit')
      await page.waitForURL(/warning\.html/, { timeout: 10000 })
      results.checks.warningPage = page.url().includes('warning.html')
      await page.click('#wg-continue')
      await page.waitForURL(`http://warn.test:${HTTP_PORT}/t4`, { timeout: 10000 })
      results.checks.warningContinue = page.url().includes('warn.test')
      await sleep(1000)
      await page.screenshot({ path: path.join(shotsDir, 'p4-warn-continued.png') })
      await page.close()
    }
    log('caso bloqueo dom')
    {
      const { page } = await nav(`http://dom-block.test:${HTTP_PORT}/login`, 'commit')
      await page.waitForSelector('[data-webguard-overlay]', { timeout: 10000 })
      results.checks.domBlockOverlay = true
      await page.screenshot({ path: path.join(shotsDir, 'p4-dom-block.png') })
      await page.close()
    }
    log('verificando sincronizacion')
    {
      const online = await status()
      results.checks.apiOnline = online.apiOnline === true
      const synced = await waitForEvents(
        'http://127.0.0.1:8000',
        (items) => items.some((item) => item.domain === 'warn.test' && item.userDecision === 'warned')
      )
      results.checks.warnedEventSynced = Boolean(synced)
      results.checks.eventCount = synced?.length ?? 0
      const allEvents = await fetch('http://127.0.0.1:8000/api/events?pageSize=100').then((r) => r.json())
      results.backendEvents = (allEvents.items ?? []).map((e) => ({ domain: e.domain, action: e.action, userDecision: e.userDecision, revision: e.revision, riskLevel: e.riskLevel, score: e.score }))
      results.diagnostics = await control.evaluate(async () => {
        const stored = await chrome.storage.local.get(['wgDiag', 'wgEventQueue', 'wgApiOnline'])
        return {
          apiOnline: stored.wgApiOnline,
          queue: (stored.wgEventQueue ?? []).map((item) => ({ id: item.payload.id, revision: item.payload.revision, action: item.payload.action, domain: item.payload.domain })),
          diag: (stored.wgDiag ?? []).slice(-12),
        }
      })
    }
    log('caso offline')
    {
      await control.evaluate(async () => {
        const stored = await chrome.storage.local.get('wgConfig')
        await chrome.storage.local.set({
          wgConfig: { ...(stored.wgConfig ?? {}), apiBaseUrl: 'http://127.0.0.1:9' },
        })
      })
      const { page } = await nav(`http://legit.test:${HTTP_PORT}/offline`)
      await sleep(1500)
      const offline = await status()
      results.checks.offlineQueue = offline.apiOnline === false && offline.queueSize > 0
      await control.evaluate(async () => {
        const stored = await chrome.storage.local.get('wgConfig')
        await chrome.storage.local.set({
          wgConfig: { ...(stored.wgConfig ?? {}), apiBaseUrl: 'http://127.0.0.1:8000' },
        })
      })
      await sync()
      const synced = await waitForEvents(
        'http://127.0.0.1:8000',
        (items) => items.some((item) => item.reducedUrl.includes('/offline'))
      )
      results.checks.offlineResync = Boolean(synced)
      await page.close()
    }
    results.ok = Object.values(results.checks).every(Boolean)
    log('casos completados')
  } finally {
    if (context) await context.close()
    server.close()
    backend.kill('SIGTERM')
    await new Promise((resolve) => {
      backend.once('exit', resolve)
      setTimeout(resolve, 5000)
    })
    backendLog.end()
    fs.writeFileSync(
      path.join(resultsDir, 'p4-results.json'),
      JSON.stringify(results, null, 2)
    )
  }
  console.log(JSON.stringify(results, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
