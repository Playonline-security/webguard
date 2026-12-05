import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const extPath = path.join(repoRoot, 'apps/extension/.output/chrome-mv3')
const resultsDir = path.join(here, 'results')
const resultsFile = path.join(resultsDir, 'style-preservation.json')

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pageHtml({ inline }) {
  const rootStyle = inline
    ? ' style="visibility: visible !important; background-color: rgb(18, 52, 86) !important;"'
    : ''
  const rootCss = inline
    ? ''
    : 'html { visibility: visible; background-color: rgb(18, 52, 86); }'
  return `<!doctype html>
<html lang="es"${rootStyle}>
<head>
  <meta charset="utf-8">
  <title>WebGuard style fixture</title>
  <style>
    ${rootCss}
    body { margin: 0; background-color: rgb(241, 245, 249); color: rgb(15, 23, 42); }
  </style>
</head>
<body>
  <h1>Contenido permitido</h1>
</body>
</html>`
}

function startStyleServer() {
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(pageHtml({ inline: pathname === '/inline' }))
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port })
    })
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
  return control
}

async function configure(control, protectionEnabled) {
  await control.evaluate(async (enabled) => {
    const stored = await chrome.storage.local.get('wgConfig')
    await chrome.storage.local.set({
      wgConfig: {
        ...(stored.wgConfig ?? {}),
        apiBaseUrl: 'http://127.0.0.1:9',
        dashboardUrl: 'http://127.0.0.1:9',
        protectionEnabled: enabled,
      },
    })
  }, protectionEnabled)
  await control.evaluate(() =>
    chrome.runtime.sendMessage({ type: 'REFRESH_CONFIG' })
  )
}

async function waitForAllowedRender(page) {
  await page.waitForLoadState('load')
  await page.waitForFunction(
    () => {
      const root = document.documentElement
      return (
        root &&
        root.style.getPropertyValue('visibility') !== 'hidden' &&
        !document.querySelector('[data-webguard-overlay]')
      )
    },
    { timeout: 8000 }
  )
  await sleep(250)
}

async function readStyles(page) {
  return page.evaluate(() => {
    const readInline = (element) => {
      if (!element) return null
      const style = element.style
      const read = (property) => ({
        value: style.getPropertyValue(property),
        priority: style.getPropertyPriority(property),
      })
      return {
        background: read('background'),
        backgroundColor: read('background-color'),
        visibility: read('visibility'),
      }
    }
    const readComputed = (element) => {
      if (!element) return null
      const style = getComputedStyle(element)
      return {
        background: style.background,
        backgroundColor: style.backgroundColor,
        visibility: style.visibility,
      }
    }
    const root = document.documentElement
    const body = document.body
    return {
      rootInline: readInline(root),
      rootComputed: readComputed(root),
      bodyInline: readInline(body),
      bodyComputed: readComputed(body),
      styleTags: document.querySelectorAll('style').length,
      overlay: Boolean(document.querySelector('[data-webguard-overlay]')),
    }
  })
}

async function capture(browser, baseUrl, pathname) {
  const page = await browser.newPage()
  await page.goto(`${baseUrl}${pathname}`, { waitUntil: 'load' })
  await waitForAllowedRender(page)
  const styles = await readStyles(page)
  await page.close()
  return styles
}

function compare(label, baseline, candidate, checks) {
  const keys = [
    'rootInline',
    'rootComputed',
    'bodyInline',
    'bodyComputed',
    'styleTags',
    'overlay',
  ]
  for (const key of keys) {
    const equal =
      JSON.stringify(baseline[key]) === JSON.stringify(candidate[key])
    checks[`${label}.${key}`] = {
      ok: equal,
      baseline: baseline[key],
      candidate: candidate[key],
    }
  }
}

async function main() {
  if (!fs.existsSync(extPath)) {
    throw new Error(`No existe la extension compilada en ${extPath}`)
  }
  fs.mkdirSync(resultsDir, { recursive: true })
  const results = {
    startedAt: new Date().toISOString(),
    checks: {},
    details: {},
    ok: false,
  }
  let browser
  let context
  let control
  let server
  let port
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webguard-styles-'))

  try {
    const started = await startStyleServer()
    server = started.server
    port = started.port
    const baseUrl = `http://127.0.0.1:${port}`
    const routes = ['/inline', '/stylesheet']

    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
    const baseline = {}
    for (const route of routes) {
      baseline[route] = await capture(browser, baseUrl, route)
    }
    await browser.close()
    browser = null

    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${extPath}`,
        `--load-extension=${extPath}`,
        '--no-sandbox',
      ],
    })
    control = await openControl(context)

    await configure(control, true)
    const enabled = {}
    for (const route of routes) {
      enabled[route] = await capture(context, baseUrl, route)
    }

    await configure(control, false)
    const disabled = {}
    for (const route of routes) {
      disabled[route] = await capture(context, baseUrl, route)
    }

    for (const route of routes) {
      compare(`${route}.enabled`, baseline[route], enabled[route], results.checks)
      compare(
        `${route}.disabled`,
        baseline[route],
        disabled[route],
        results.checks
      )
    }
    results.details = { baseline, enabled, disabled }
    results.ok = Object.values(results.checks).every((check) => check.ok)
  } finally {
    if (control) await control.close().catch(() => undefined)
    if (context) await context.close().catch(() => undefined)
    if (browser) await browser.close().catch(() => undefined)
    if (server) await new Promise((resolve) => server.close(resolve))
    results.finishedAt = new Date().toISOString()
    fs.writeFileSync(resultsFile, `${JSON.stringify(results, null, 2)}\n`)
  }

  console.log(JSON.stringify({ ok: results.ok, checks: results.checks }, null, 2))
  if (!results.ok) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
