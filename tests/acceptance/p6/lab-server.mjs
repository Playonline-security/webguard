import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
const certDir = path.join(here, '.certs')
const keyPath = path.join(certDir, 'key.pem')
const certPath = path.join(certDir, 'cert.pem')

export const HTTP_PORT = 8787
export const HTTPS_PORT = 8443
export const definitions = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'tests/scenarios/definitions.json'), 'utf8')
)

const hostToCase = new Map()
for (const testCase of definitions.cases) {
  const host = new URL(testCase.url).hostname.toLowerCase()
  if (hostToCase.has(host)) {
    throw new Error(`Host duplicado en el laboratorio P6: ${host}`)
  }
  hostToCase.set(host, testCase)
}

const manualHosts = [
  'legit.test',
  'url-block.test',
  'warn.test',
  'dom-block.test',
  'dnr-blocked.test',
  'critical.test',
]

const hosts = new Set(['localhost', ...manualHosts])
for (const testCase of definitions.cases) {
  hosts.add(new URL(testCase.url).hostname.toLowerCase())
  if (testCase.redirectTo) hosts.add(new URL(testCase.redirectTo).hostname.toLowerCase())
}

function ensureCert() {
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) return
  fs.mkdirSync(certDir, { recursive: true })
  const certHosts = new Set([...hosts, ...manualHosts])
  const subjectAltName = Array.from(certHosts)
    .map((host) => (net.isIP(host) ? `IP:${host}` : `DNS:${host}`))
    .join(',')
  execFileSync('openssl', [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '2',
    '-keyout',
    keyPath,
    '-out',
    certPath,
    '-subj',
    '/CN=webguard-p6',
    '-addext',
    `subjectAltName=${subjectAltName}`,
  ], { stdio: 'ignore' })
}

export function hostResolverRules() {
  return Array.from(hosts)
    .map((host) => `MAP ${host} 127.0.0.1`)
    .join(',')
}

export function materializedTarget(testCase) {
  if (!testCase.redirectTo) return null
  const target = new URL(testCase.redirectTo)
  if (
    testCase.expected?.indicators?.includes('IND01') &&
    target.href.length < 150
  ) {
    target.searchParams.set('wg_case', testCase.id)
  }
  return target.toString()
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function formHtml(config) {
  const action = config.action ?? ''
  const method = config.method ?? 'post'
  const formAction = config.formAction
    ? ` formaction="${escapeHtml(config.formAction)}"`
    : ''
  const formMethod = config.formMethod
    ? ` formmethod="${escapeHtml(config.formMethod)}"`
    : ''
  return `<form action="${escapeHtml(action)}" method="${escapeHtml(method)}">
    <label>Usuario <input name="user" autocomplete="username"></label>
    <label>Clave <input name="pass" type="password" autocomplete="current-password"></label>
    <button type="submit"${formAction}${formMethod}>Entrar</button>
  </form>`
}

function injectedFormScript(config) {
  const payload = JSON.stringify({
    action: config.action ?? '',
    method: config.method ?? 'post',
    formAction: config.formAction ?? '',
    formMethod: config.formMethod ?? '',
    delayMs: Number(config.delayMs ?? 600),
  }).replaceAll('<', '\\u003c')
  return `<script>
    (() => {
      const cfg = ${payload};
      setTimeout(() => {
        const form = document.createElement('form');
        form.setAttribute('action', cfg.action);
        form.setAttribute('method', cfg.method);
        const userLabel = document.createElement('label');
        userLabel.textContent = 'Usuario ';
        const user = document.createElement('input');
        user.name = 'user';
        user.autocomplete = 'username';
        userLabel.append(user);
        const passLabel = document.createElement('label');
        passLabel.textContent = 'Clave ';
        const pass = document.createElement('input');
        pass.name = 'pass';
        pass.type = 'password';
        pass.autocomplete = 'current-password';
        passLabel.append(pass);
        const button = document.createElement('button');
        button.type = 'submit';
        button.textContent = 'Entrar';
        if (cfg.formAction) button.setAttribute('formaction', cfg.formAction);
        if (cfg.formMethod) button.setAttribute('formmethod', cfg.formMethod);
        form.append(userLabel, passLabel, button);
        document.body.append(form);
      }, cfg.delayMs);
    })();
  </script>`
}

function telemetryScript() {
  return `<script>
    try {
      navigator.sendBeacon(
        '/executed?host=' + encodeURIComponent(location.host) +
        '&path=' + encodeURIComponent(location.pathname)
      );
    } catch (error) {}
  </script>`
}

function pageHtml(testCase) {
  const body = testCase.body ?? `<h1>${escapeHtml(testCase.title)}</h1>`
  const form = testCase.form ? formHtml(testCase.form) : ''
  const injected = testCase.injectForm
    ? injectedFormScript(testCase.injectForm)
    : ''
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>${testCase.id} · ${escapeHtml(testCase.title)}</title>
</head>
<body data-case-id="${testCase.id}" data-case-class="${testCase.className}">
  <h1 data-case="${testCase.id}">${escapeHtml(testCase.title)}</h1>
  ${body}
  ${form}
  ${injected}
  ${telemetryScript()}
</body>
</html>`
}

function genericHtml(host, pathname, extra = '') {
  return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><title>${escapeHtml(host)}</title></head>
<body data-case-id="generic" data-host="${escapeHtml(host)}">
  <h1 data-host="${escapeHtml(host)}">${escapeHtml(host)}${escapeHtml(pathname)}</h1>
  ${extra}
  ${telemetryScript()}
</body>
</html>`
}

function frameHtml(host, pathname, child) {
  const src = child || 'about:blank'
  return genericHtml(
    host,
    pathname,
    `<iframe title="Subframe WebGuard" src="${escapeHtml(src)}" width="480" height="260"></iframe>`
  )
}

function handler(requests, executed) {
  return (req, res) => {
    const protocol = req.socket.encrypted ? 'https' : 'http'
    const hostHeader = req.headers.host || 'unknown'
    const host = hostHeader.split(':')[0].toLowerCase()
    const url = new URL(req.url || '/', `${protocol}://${hostHeader}`)

    if (url.pathname === '/executed') {
      executed.push({ host, path: url.pathname, at: Date.now() })
      res.writeHead(204)
      res.end()
      return
    }

    if (url.pathname === '/favicon.ico') {
      res.writeHead(204)
      res.end()
      return
    }

    if (url.pathname === '/__frame') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(frameHtml(host, url.pathname, url.searchParams.get('child')))
      return
    }

    if (url.pathname === '/__form') {
      const action = url.searchParams.get('action') ?? ''
      const method = url.searchParams.get('method') ?? 'post'
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(
        genericHtml(
          host,
          url.pathname,
          formHtml({ action, method })
        )
      )
      return
    }

    const testCase = hostToCase.get(host)
    const record = {
      host,
      path: url.pathname + url.search,
      protocol,
      caseId: testCase?.id ?? null,
      at: Date.now(),
    }
    requests.push(record)

    if (testCase?.redirectTo) {
      const target = materializedTarget(testCase)
      record.redirectTo = target
      res.writeHead(302, { location: target })
      res.end()
      return
    }

    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(testCase ? pageHtml(testCase) : genericHtml(host, url.pathname))
  }
}

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error)
    server.once('error', onError)
    server.listen(port, host, () => {
      server.removeListener('error', onError)
      resolve()
    })
  })
}

export async function startLab(options = {}) {
  const host = options.host ?? '127.0.0.1'
  ensureCert()
  const requests = []
  const executed = []
  const app = handler(requests, executed)
  const httpServer = http.createServer(app)
  const httpsServer = https.createServer(
    { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
    app
  )

  await listen(httpServer, HTTP_PORT, host)
  await listen(httpsServer, HTTPS_PORT, host)

  return {
    definitions,
    executed,
    hosts: Array.from(hosts),
    hostResolverRules: hostResolverRules(),
    httpPort: HTTP_PORT,
    httpsPort: HTTPS_PORT,
    requests,
    close: () =>
      Promise.all(
        [httpServer, httpsServer].map(
          (server) =>
            new Promise((resolve) => {
              server.closeAllConnections?.()
              server.close(() => resolve())
            })
        )
      ),
  }
}
