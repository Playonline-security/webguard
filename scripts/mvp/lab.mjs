import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { definitions, startLab } from '../../tests/acceptance/p6/lab-server.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const runDir = path.join(repoRoot, '.run')
const configPath = path.join(runDir, 'lab-config.json')

const extraHosts = [
  'legit.test',
  'url-block.test',
  'warn.test',
  'dom-block.test',
  'dnr-blocked.test',
  'critical.test',
]
const blockedExternalHosts = ['accounts.google.com', '203.0.113.10']

const hosts = new Set(['localhost'])
for (const testCase of definitions.cases) {
  hosts.add(new URL(testCase.url).hostname.toLowerCase())
  if (testCase.redirectTo) {
    hosts.add(new URL(testCase.redirectTo).hostname.toLowerCase())
  }
}
for (const host of extraHosts) hosts.add(host)

fs.mkdirSync(runDir, { recursive: true })
const lab = await startLab({ host: process.env.WEBGUARD_LAB_HOST ?? '0.0.0.0' })
const config = {
  httpPort: lab.httpPort,
  httpsPort: lab.httpsPort,
  hosts: Array.from(hosts).sort(),
  blockedExternalHosts,
}
fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)

console.log(`[lab] HTTP ${lab.httpPort}, HTTPS ${lab.httpsPort}`)
console.log(`[lab] hosts ${config.hosts.length}, config ${configPath}`)

let closing = false
async function shutdown() {
  if (closing) return
  closing = true
  await lab.close()
  process.exit(0)
}

process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
await new Promise(() => {})
