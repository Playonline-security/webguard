#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const [dashboardIndex = 'dist/index.html', prototypeIndex = 'dist/prototype/index.html', output = 'dist/404.html'] =
  process.argv.slice(2)

function escapeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function extractAssets(file, kind) {
  if (!fs.existsSync(file)) {
    throw new Error(`No existe ${file}`)
  }
  const html = fs.readFileSync(file, 'utf8')
  const css = Array.from(
    html.matchAll(/<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/g),
    (match) => match[1]
  )
  const js = Array.from(
    html.matchAll(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/g),
    (match) => match[1]
  )
  if (js.length === 0) {
    throw new Error(`No se encontraron scripts en ${file}`)
  }
  const assetBase = js[0].slice(0, js[0].indexOf('assets/'))
  return { kind, css, js, base: assetBase || '/' }
}

function inferBase(asset) {
  return asset.base.endsWith('/') ? asset.base : `${asset.base}/`
}

const dashboard = extractAssets(dashboardIndex, 'dashboard')
const prototype = extractAssets(prototypeIndex, 'prototype')
const dashboardBase = inferBase(dashboard)
const prototypeBase = inferBase(prototype)
const payload = {
  dashboard: { base: dashboardBase, css: dashboard.css, js: dashboard.js },
  prototype: { base: prototypeBase, css: prototype.css, js: prototype.js },
}

const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <meta name="theme-color" content="#0a1b33" />
    <title>WebGuard</title>
    <style>
      html, body { margin: 0; min-height: 100%; background: #f4f1ea; }
      body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
      #webguard-404-loading {
        display: grid;
        place-items: center;
        min-height: 100vh;
        color: #5d6675;
        font-size: 14px;
      }
    </style>
  </head>
  <body>
    <div id="root"><div id="webguard-404-loading">Cargando WebGuard…</div></div>
    <script>
      ;(() => {
        const apps = ${escapeJson(payload)}
        const base = apps.dashboard.base
        const url = new URL(window.location.href)
        const prototypeBase = apps.prototype.base
        const isPrototype =
          url.pathname === prototypeBase.replace(/\\/$/, '') ||
          url.pathname.startsWith(prototypeBase)
        const relative = url.pathname.startsWith(base)
          ? url.pathname.slice(base.length)
          : url.pathname.replace(/^\\/+/, '')
        const legacyRoutes = new Set(['preview', 'demo/warning', 'demo/blocked'])
        if (
          !isPrototype &&
          (legacyRoutes.has(relative.replace(/\\/+$/, '')) ||
            url.searchParams.has('tab') ||
            url.searchParams.has('state'))
        ) {
          window.location.replace(base + 'prototype/' + url.search + url.hash)
          return
        }
        const app = isPrototype ? apps.prototype : apps.dashboard
        const root = document.getElementById('root')
        document.title = isPrototype ? 'WebGuard · Prototipo' : 'WebGuard · Centro de control'
        document.documentElement.lang = 'es'
        const baseTag = document.createElement('base')
        baseTag.href = app.base
        document.head.appendChild(baseTag)
        for (const href of app.css) {
          const link = document.createElement('link')
          link.rel = 'stylesheet'
          link.href = href
          document.head.appendChild(link)
        }
        if (root) root.textContent = ''
        for (const src of app.js) {
          const script = document.createElement('script')
          script.type = 'module'
          script.src = src
          document.body.appendChild(script)
        }
      })()
    </script>
    <noscript>WebGuard necesita JavaScript para funcionar.</noscript>
  </body>
</html>
`

fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, html)
console.log(`404 generado: ${output}`)
console.log(`Dashboard: ${dashboardBase}`)
console.log(`Prototipo: ${prototypeBase}`)
