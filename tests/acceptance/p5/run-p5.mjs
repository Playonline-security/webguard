import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { waitForAcceptanceBackend } from '../backend-health.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const backendDir = path.join(repoRoot, 'backend')
const dashboardDir = path.join(repoRoot, 'apps/dashboard')
const resultsDir = path.join(here, 'results')
const shotsDir = path.join(resultsDir, 'screenshots')

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(url, timeoutMs = 40000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
    } catch {
      // reintentar
    }
    await sleep(500)
  }
  return false
}

function eventPayload({ id, domain, action, riskLevel, score, indicators, userDecision, criticalConditions = [] }) {
  return {
    id,
    installationId: 'p5-smoke',
    domain,
    reducedUrl: `http://${domain}:8787/`,
    path: '/',
    score,
    maxPossibleScore: 16,
    sensitivity: 'balanced',
    riskLevel,
    indicators,
    criticalConditions,
    action,
    userDecision,
    listMatch: 'none',
    browser: 'chrome',
    occurredAt: new Date().toISOString(),
    configVersion: 1,
    revision: 1,
  }
}

const indicator = (code, name, weight, reason) => ({ code, name, weight, reason })

const events = [
  eventPayload({
    id: crypto.randomUUID(),
    domain: 'legit.test',
    action: 'allow',
    riskLevel: 'low',
    score: 1,
    userDecision: 'allowed',
    indicators: [indicator('IND05', 'Navegacion sin HTTPS', 1, 'La URL usa HTTP simple.')],
  }),
  eventPayload({
    id: crypto.randomUUID(),
    domain: 'warn.test',
    action: 'warn',
    riskLevel: 'medium',
    score: 4,
    userDecision: null,
    indicators: [
      indicator('IND05', 'Navegacion sin HTTPS', 1, 'La URL usa HTTP simple.'),
      indicator('IND08', 'Suplantacion Unicode', 3, 'Mezcla de scripts en el dominio.'),
    ],
  }),
  eventPayload({
    id: crypto.randomUUID(),
    domain: 'url-block.test',
    action: 'block',
    riskLevel: 'high',
    score: 7,
    userDecision: 'blocked',
    indicators: [
      indicator('IND05', 'Navegacion sin HTTPS', 1, 'La URL usa HTTP simple.'),
      indicator('IND06', 'TLD de riesgo', 1, 'El sufijo publico es de riesgo.'),
      indicator('IND07', 'Suplantacion de marca o intencion', 2, 'Intencion sensible.'),
      indicator('IND08', 'Suplantacion Unicode', 3, 'Mezcla de scripts en el dominio.'),
    ],
  }),
  eventPayload({
    id: crypto.randomUUID(),
    domain: 'critical.test',
    action: 'block',
    riskLevel: 'critical',
    score: 7,
    userDecision: 'blocked',
    indicators: [
      indicator('IND05', 'Navegacion sin HTTPS', 1, 'La URL usa HTTP simple.'),
      indicator('IND06', 'TLD de riesgo', 1, 'El sufijo publico es de riesgo.'),
      indicator('IND07', 'Suplantacion de marca o intencion', 2, 'Intencion sensible.'),
      indicator('IND08', 'Suplantacion unicode', 3, 'Mezcla de scripts en el dominio.'),
    ],
    criticalConditions: [
      { code: 'CC01', name: 'Suplantacion Unicode', reason: 'Marca y dominio sospechosos.' },
    ],
  }),
]

function log(message) {
  console.log(`[p5] ${message}`)
}

async function main() {
  log('inicio')
  fs.mkdirSync(shotsDir, { recursive: true })
  const backendLog = fs.createWriteStream(path.join(resultsDir, 'backend.log'))
  const viteLog = fs.createWriteStream(path.join(resultsDir, 'vite.log'))
  const backend = spawn(
    path.join(backendDir, '.venv/bin/python'),
    [path.join(repoRoot, 'tests/acceptance/p4/backend-fixture.py')],
    { cwd: backendDir, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  backend.stdout.pipe(backendLog)
  backend.stderr.pipe(backendLog)
  const vite = spawn(
    path.join(repoRoot, 'node_modules/.bin/vite'),
    ['--host', '127.0.0.1', '--port', '5173'],
    { cwd: dashboardDir, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  vite.stdout.pipe(viteLog)
  vite.stderr.pipe(viteLog)
  const results = { startedAt: new Date().toISOString(), checks: {}, notes: [] }
  let browser
  try {
    log('esperando backend')
    await waitForAcceptanceBackend('http://127.0.0.1:8000')
    log('esperando vite')
    if (!(await waitFor('http://localhost:5173/'))) throw new Error('Vite no respondio')
    log('sembrando eventos')
    const sync = await fetch('http://127.0.0.1:8000/api/events/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events }),
    })
    if (!sync.ok) throw new Error(`No se pudieron sembrar eventos: ${sync.status}`)
    const syncBody = await sync.json()
    results.seeded = syncBody.summary

    log('lanzando chromium')
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    log('abriendo dashboard')
    await page.goto('http://localhost:5173/dashboard', { waitUntil: 'networkidle' })
    await page.getByText('Sitios analizados').first().waitFor({ timeout: 15000 })
    results.checks.dashboardLoaded = true
    results.checks.dashboardHasRealEvent = await page.getByText('warn.test').first().isVisible()
    results.checks.noSimulatedData = (await page.getByText(/simulad/i).count()) === 0
    await page.screenshot({ path: path.join(shotsDir, 'p5-dashboard.png'), fullPage: true })

    await page.locator('a.nav-item[href="/events"]').click()
    await page.getByText('Historial de eventos').waitFor()
    results.checks.eventsLoaded = (await page.getByText('critical.test').count()) > 0
    await page.screenshot({ path: path.join(shotsDir, 'p5-events.png'), fullPage: true })
    await page.locator('.event-row').first().click()
    await page.getByText('Detalle del evento').waitFor()
    results.checks.eventDetailLoaded = true
    await page.screenshot({ path: path.join(shotsDir, 'p5-event-detail.png'), fullPage: true })
    await page.getByRole('button', { name: 'Cerrar detalle' }).click()
    await page.locator('dialog.drawer').waitFor({ state: 'hidden' })

    await page.locator('a.nav-item[href="/rules"]').click()
    await page.getByText('Cómo se calcula el riesgo').waitFor()
    results.checks.rulesLoaded = (await page.getByText('Navegacion sin HTTPS').count()) > 0
    await page.screenshot({ path: path.join(shotsDir, 'p5-rules.png'), fullPage: true })

    await page.locator('a.nav-item[href="/settings"]').click()
    await page.getByText('Guardado en la API').waitFor()
    results.checks.settingsLoaded = (await page.getByText('example.com').count()) === 0
    await page.screenshot({ path: path.join(shotsDir, 'p5-settings.png'), fullPage: true })
    results.ok = Object.values(results.checks).every(Boolean)
    log('casos completados')
  } finally {
    if (browser) await browser.close()
    vite.kill('SIGTERM')
    backend.kill('SIGTERM')
    await Promise.all([
      new Promise((resolve) => {
        vite.once('exit', resolve)
        setTimeout(resolve, 4000)
      }),
      new Promise((resolve) => {
        backend.once('exit', resolve)
        setTimeout(resolve, 6000)
      }),
    ])
    backendLog.end()
    viteLog.end()
    fs.writeFileSync(path.join(resultsDir, 'p5-results.json'), JSON.stringify(results, null, 2))
  }
  console.log(JSON.stringify(results, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
