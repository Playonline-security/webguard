import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import {
  definitions,
  materializedTarget,
  startLab,
} from './lab-server.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const resultsDir = path.join(here, 'results')
const resultsFile = path.join(resultsDir, 'p6-results.json')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function sameTarget(actual, expected) {
  const a = new URL(actual)
  const e = new URL(expected)
  return (
    a.protocol === e.protocol &&
    a.host === e.host &&
    a.pathname === e.pathname &&
    a.search === e.search
  )
}

function validateDefinitions() {
  assert(definitions.cases.length === 20, 'El laboratorio debe tener 20 casos')
  const legit = definitions.cases.filter((item) => item.className === 'legit')
  const suspicious = definitions.cases.filter(
    (item) => item.className === 'suspicious'
  )
  assert(legit.length === 10, 'Deben existir 10 casos legitimos')
  assert(suspicious.length === 10, 'Deben existir 10 casos sospechosos')
  assert(
    legit.map((item) => item.id).sort().join(',') ===
      Array.from({ length: 10 }, (_, index) => `CL${String(index + 1).padStart(2, '0')}`)
        .sort()
        .join(','),
    'Los identificadores legitimos deben ser CL01-CL10'
  )
  assert(
    suspicious.map((item) => item.id).sort().join(',') ===
      Array.from({ length: 10 }, (_, index) => `CS${String(index + 1).padStart(2, '0')}`)
        .sort()
        .join(','),
    'Los identificadores sospechosos deben ser CS01-CS10'
  )
  for (const testCase of definitions.cases) {
    assert(testCase.url, `${testCase.id}: falta URL`)
    assert(testCase.expected, `${testCase.id}: falta expectativa`)
    assert(
      ['none', 'low', 'medium', 'high', 'critical'].includes(
        testCase.expected.riskLevel
      ),
      `${testCase.id}: riesgo esperado invalido`
    )
    assert(
      ['allow', 'warn', 'block'].includes(testCase.expected.action),
      `${testCase.id}: accion esperada invalida`
    )
    assert(
      Array.isArray(testCase.expected.indicators),
      `${testCase.id}: indicadores esperados invalidos`
    )
    assert(
      Array.isArray(testCase.expected.criticalConditions),
      `${testCase.id}: condiciones criticas esperadas invalidas`
    )
  }
}

async function inspectForm(page, config) {
  const form = page.locator('form').first()
  if ((await form.count()) !== 1) {
    return { formOk: false, passwordOk: false }
  }
  const actual = await form.evaluate((element) => {
    const submit = element.querySelector(
      'button[type="submit"], input[type="submit"]'
    )
    return {
      action: element.getAttribute('action') ?? '',
      method: (element.getAttribute('method') ?? '').toLowerCase(),
      formAction: submit?.getAttribute('formaction') ?? '',
      formMethod: (submit?.getAttribute('formmethod') ?? '').toLowerCase(),
      password: Boolean(element.querySelector('input[type="password"]')),
    }
  })
  let formOk =
    actual.action === String(config.action ?? '') &&
    actual.method === String(config.method ?? 'post').toLowerCase()
  if (config.formAction) {
    formOk = formOk && actual.formAction === String(config.formAction)
  }
  if (config.formMethod) {
    formOk =
      formOk && actual.formMethod === String(config.formMethod).toLowerCase()
  }
  return {
    actual,
    formOk,
    passwordOk: actual.password === Boolean(config.password),
  }
}

async function main() {
  fs.mkdirSync(resultsDir, { recursive: true })
  const results = {
    startedAt: new Date().toISOString(),
    frozenAt: definitions.frozenAt,
    sensitivity: definitions.sensitivity,
    environment: {},
    checks: {},
    cases: [],
    notes: [],
    ok: false,
  }
  let lab
  let browser
  let context

  try {
    validateDefinitions()
    results.checks.definitions = true

    lab = await startLab()
    results.environment = {
      httpPort: lab.httpPort,
      httpsPort: lab.httpsPort,
      hostResolverRules: lab.hostResolverRules,
    }

    browser = await chromium.launch({
      headless: true,
      channel: 'chromium',
      args: [
        '--no-sandbox',
        '--ignore-certificate-errors',
        `--host-resolver-rules=${lab.hostResolverRules}`,
      ],
    })
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    })
    results.environment.browserVersion = browser.version()

    for (const testCase of definitions.cases) {
      const page = await context.newPage()
      const before = lab.requests.length
      const expectedTarget = materializedTarget(testCase) ?? testCase.url
      const initialHost = new URL(testCase.url).hostname.toLowerCase()
      const finalHost = new URL(expectedTarget).hostname.toLowerCase()
      let response = null
      let navigationError = null

      try {
        response = await page.goto(testCase.url, {
          waitUntil: 'load',
          timeout: 15000,
        })
        if (testCase.injectForm) {
          await page.waitForSelector('form', { timeout: 5000 })
        }
      } catch (error) {
        navigationError = String(error?.message ?? error).split('\n')[0]
      }

      const finalUrl = page.url()
      const formConfig = testCase.form ?? testCase.injectForm
      const formCheck = formConfig
        ? await inspectForm(page, formConfig)
        : {
            formOk: (await page.locator('form').count()) === 0,
            passwordOk: true,
          }
      const requests = lab.requests.slice(before)
      const requestSeen = requests.some((item) => item.host === initialHost)
      const targetRequestSeen = requests.some((item) => item.host === finalHost)
      const markerOk = testCase.redirectTo
        ? (await page.locator('[data-case-id="generic"]').count()) > 0
        : (await page.locator(`[data-case-id="${testCase.id}"]`).count()) > 0
      const checks = {
        navigationOk: navigationError === null,
        statusOk: response?.status() === 200,
        finalUrlOk: sameTarget(finalUrl, expectedTarget),
        markerOk,
        formOk: formCheck.formOk,
        passwordOk: formCheck.passwordOk,
        requestSeen,
        targetRequestSeen,
      }
      const ok = Object.values(checks).every(Boolean)
      if (!ok) {
        results.notes.push(`${testCase.id}: ${JSON.stringify(checks)}`)
      }
      if (testCase.id === 'CS08') {
        results.notes.push(
          'CS08: el navegador normaliza %2e%2e y acorta la URL a 147 caracteres; el laboratorio agrega ?wg_case=CS08 para conservar la longitud congelada >=150 sin cambiar host ni ruta.'
        )
      }
      results.cases.push({
        id: testCase.id,
        className: testCase.className,
        title: testCase.title,
        startUrl: testCase.url,
        expectedTarget,
        finalUrl,
        navigationError,
        checks,
        form: formCheck.actual ?? null,
        requests: requests.map(
          (item) => `${item.protocol}://${item.host}${item.path}`
        ),
        ok,
      })
      await page.close()
    }

    results.checks.cases = results.cases.every((item) => item.ok)
    results.checks.counts =
      results.cases.filter((item) => item.className === 'legit').length === 10 &&
      results.cases.filter((item) => item.className === 'suspicious').length === 10
    results.summary = {
      total: results.cases.length,
      passed: results.cases.filter((item) => item.ok).length,
      failed: results.cases.filter((item) => !item.ok).length,
    }
    results.ok = Object.values(results.checks).every(Boolean)
  } finally {
    if (context) await context.close()
    if (browser) await browser.close()
    if (lab) await lab.close()
    fs.writeFileSync(resultsFile, JSON.stringify(results, null, 2))
  }

  console.log(
    JSON.stringify(
      {
        ok: results.ok,
        summary: results.summary,
        checks: results.checks,
        failed: results.cases.filter((item) => !item.ok).map((item) => item.id),
      },
      null,
      2
    )
  )
  if (!results.ok) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
