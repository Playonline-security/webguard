import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const certDir = path.join(here, '.certs')
const keyPath = path.join(certDir, 'key.pem')
const certPath = path.join(certDir, 'cert.pem')

export const HTTP_PORT = 8787
export const HTTPS_PORT = 8443

function ensureCert() {
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) return
  fs.mkdirSync(certDir, { recursive: true })
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-keyout', keyPath, '-out', certPath,
    '-subj', '/CN=webguard.test',
    '-addext', 'subjectAltName=DNS:url-block.test,DNS:warn.test,DNS:dnr-blocked.test,DNS:dom-block.test,DNS:legit.test,DNS:localhost',
  ], { stdio: 'ignore' })
}

function html(host, pathname, extra = '') {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>${host}</title></head>
<body><h1 data-host="${host}">${host}${pathname}</h1>${extra}
<script>try{navigator.sendBeacon('/executed?host='+encodeURIComponent(location.host)+'&path='+encodeURIComponent(location.pathname));}catch(e){}</script>
</body></html>`
}

function loginForm() {
  return `<form action="/submit" method="post">
    <label>Usuario <input name="user" autocomplete="username"></label>
    <label>Clave <input name="pass" type="password" autocomplete="current-password"></label>
    <button type="submit">Entrar</button>
  </form>`
}

function handler(requests, executed) {
  return (req, res) => {
    const host = (req.headers.host || '').split(':')[0]
    const url = new URL(req.url || '/', `http://${req.headers.host || 'unknown'}`)
    const pathname = url.pathname

    if (pathname === '/executed') {
      executed.push({ host, at: Date.now() })
      res.writeHead(204)
      res.end()
      return
    }

    requests.push({ host, path: pathname + url.search, protocol: req.socket.encrypted ? 'https' : 'http', at: Date.now() })

    if (pathname === '/slow') {
      const ms = Math.min(Number(url.searchParams.get('ms') || 1500), 5000)
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(html(host, pathname))
      }, ms)
      return
    }

    if (pathname === '/redirect') {
      const to = url.searchParams.get('to')
      if (to) {
        res.writeHead(302, { location: to })
        res.end()
        return
      }
    }

    if (pathname === '/iframe') {
      const target = url.searchParams.get('to') || 'http://dom-block.test:8787/login'
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(html(host, pathname, `<iframe src="${target}" width="400" height="200"></iframe>`))
      return
    }

    const extra = pathname === '/login' ? loginForm() : ''
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html(host, pathname, extra))
  }
}

export function startServer() {
  ensureCert()
  const requests = []
  const executed = []
  const app = handler(requests, executed)

  const httpServer = http.createServer(app)
  const httpsServer = https.createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }, app)

  return new Promise((resolve) => {
    httpServer.listen(HTTP_PORT, '127.0.0.1', () => {
      httpsServer.listen(HTTPS_PORT, '127.0.0.1', () => {
        resolve({
          requests,
          executed,
          close: () => {
            httpServer.close()
            httpsServer.close()
          },
        })
      })
    })
  })
}
