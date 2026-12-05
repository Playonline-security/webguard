import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  band,
  createDefaultRules,
  defaultEngineConfig,
  evaluate,
  findListMatch,
  normalizeDomain,
  parseUrlContext,
  sanitizePath,
} from './index'
import type { DetectionInput, EngineConfig, FormInput } from './types'

const config = (overrides: Partial<EngineConfig> = {}): EngineConfig => ({
  ...defaultEngineConfig(),
  ...overrides,
})

const form = (overrides: Partial<FormInput> = {}): FormInput => ({
  actionRaw: '/session',
  method: 'post',
  hasPassword: true,
  hasCredentialField: true,
  ...overrides,
})

describe('normalizacion y privacidad', () => {
  it('normaliza dominio, puerto, mayusculas y punto final', () => {
    expect(normalizeDomain(' HTTPS://Example.COM.:443/path ')).toBe('example.com')
    expect(normalizeDomain('xn--mnchen-3ya.test')).toBe('xn--mnchen-3ya.test')
  })

  it('usa PSL para com.co y co.uk', () => {
    const a = parseUrlContext('https://shop.example.com.co/')
    const b = parseUrlContext('https://a.b.c.example.co.uk/')
    expect(a?.registrableDomain).toBe('example.com.co')
    expect(a?.subdomainLabels).toEqual(['shop'])
    expect(b?.registrableDomain).toBe('example.co.uk')
    expect(b?.subdomainLabels).toEqual(['a', 'b', 'c'])
  })

  it('reconoce IPv4 e IPv6', () => {
    expect(parseUrlContext('http://192.168.1.50/')?.ipVersion).toBe(4)
    expect(parseUrlContext('http://[::1]/')?.ipVersion).toBe(6)
    expect(parseUrlContext('http://999.1.1.1/')).toBeNull()
  })

  it('elimina query, fragmento y userinfo de reducedUrl', () => {
    const context = parseUrlContext('https://user:pass@example.com:8443/a?token=secret#x')
    expect(context).not.toBeNull()
    expect(context?.username).toBe('user')
    expect(sanitizePath('/a/token=abc')).toContain('[redactado]')
  })

  it('sanea rutas sensibles y trunca a 1024', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijk'
    expect(sanitizePath(`/x/${jwt}/y`)).toContain('[redactado]')
    expect(sanitizePath('/user/a@b.com')).toContain('[redactado]')
    expect(sanitizePath('/' + 'a'.repeat(2000)).length).toBeLessThanOrEqual(1024)
  })

  it('matching de listas por limite de etiqueta DNS', () => {
    const entries = [
      { domain: 'example.com', listType: 'block' as const, includeSubdomains: true },
      { domain: 'safe.example.com', listType: 'allow' as const, includeSubdomains: false },
    ]
    expect(findListMatch('a.example.com', entries)).toBe('blocklist')
    expect(findListMatch('badexample.com', entries)).toBe('none')
    expect(findListMatch('safe.example.com', entries)).toBe('blocklist')
    expect(findListMatch('sub.safe.example.com', entries)).toBe('blocklist')
  })
})

describe('limites de indicadores', () => {
  it('IND01: 149 no, 150 si, fragmento no cuenta', () => {
    const base = 'https://example.com/'
    const url149 = base + 'a'.repeat(149 - base.length)
    const url150 = base + 'a'.repeat(150 - base.length)
    expect(evaluate({ url: url149 }, config()).indicators.some((i) => i.code === 'IND01')).toBe(false)
    expect(evaluate({ url: url150 }, config()).indicators.some((i) => i.code === 'IND01')).toBe(true)
    expect(
      evaluate({ url: url149 + '#' + 'b'.repeat(100) }, config()).indicators.some(
        (i) => i.code === 'IND01'
      )
    ).toBe(false)
  })

  it('IND02: dos subdominios no, tres si', () => {
    expect(
      evaluate({ url: 'https://a.b.example.com/' }, config()).indicators.some(
        (i) => i.code === 'IND02'
      )
    ).toBe(false)
    expect(
      evaluate({ url: 'https://a.b.c.example.com/' }, config()).indicators.some(
        (i) => i.code === 'IND02'
      )
    ).toBe(true)
  })

  it('IND03: patrones anomalos y excepciones', () => {
    const active = (url: string) =>
      evaluate({ url }, config()).indicators.some((i) => i.code === 'IND03')
    expect(active('http://user:pass@example.com/')).toBe(true)
    expect(active('http://a---b.example.com/')).toBe(true)
    expect(active('http://example.com/a/%2e%2e%2f')).toBe(true)
    expect(active('http://example.com/a/%252e')).toBe(true)
    expect(active('http://example.com/a/%2f')).toBe(false)
    expect(active('http://example.com/a/%C3%B1')).toBe(false)
    expect(active('http://xn--bcher-kva.example/')).toBe(false)
  })

  it('IND04 e IND05', () => {
    const result = evaluate({ url: 'http://192.168.1.1/' }, config())
    expect(result.indicators.map((i) => i.code)).toEqual(['IND04', 'IND05'])
    expect(result.score).toBe(3)
  })

  it('IND06: catalogo configurable', () => {
    expect(
      evaluate({ url: 'https://example.xyz/' }, config()).indicators.some(
        (i) => i.code === 'IND06'
      )
    ).toBe(true)
    expect(
      evaluate({ url: 'https://example.com/' }, config()).indicators.some(
        (i) => i.code === 'IND06'
      )
    ).toBe(false)
  })

  it('IND07: marca + intencion y dominio oficial', () => {
    const active = (url: string) =>
      evaluate({ url }, config()).indicators.some((i) => i.code === 'IND07')
    expect(active('https://paypal-secure.top/')).toBe(true)
    expect(active('https://login.microsoftonline.com/')).toBe(false)
    expect(active('https://secure-login.example.com/')).toBe(false)
    expect(active('https://account-verify.xyz/')).toBe(true)
  })

  it('IND08: homografo si, IDN legitimo no', () => {
    const active = (url: string) =>
      evaluate({ url }, config()).indicators.some((i) => i.code === 'IND08')
    expect(active('https://xn--pypal-4ve.test/')).toBe(true)
    expect(active('https://xn--mnchen-3ya.test/')).toBe(false)
    expect(active('https://xn--bcher-kva.de/')).toBe(false)
  })

  it('IND09: formularios estructurales', () => {
    const active = (url: string, forms: FormInput[]) =>
      evaluate({ url, forms }, config()).indicators.some((i) => i.code === 'IND09')
    expect(active('https://example.com/login', [form({ actionRaw: '/session' })])).toBe(false)
    expect(active('http://example.com/login', [form({ actionRaw: '/session' })])).toBe(true)
    expect(active('https://example.com/login', [form({ actionRaw: '/session', method: 'get' })])).toBe(true)
    expect(active('https://example.com/login', [form({ actionRaw: 'javascript:alert(1)' })])).toBe(true)
  })
})

describe('puntuacion, sensibilidad y criticas', () => {
  it('bandas por sensibilidad', () => {
    expect(band(0, 'balanced')).toBe('none')
    expect(band(3, 'balanced')).toBe('low')
    expect(band(4, 'balanced')).toBe('medium')
    expect(band(7, 'balanced')).toBe('high')
    expect(band(4, 'low')).toBe('low')
    expect(band(9, 'low')).toBe('high')
    expect(band(2, 'high')).toBe('low')
    expect(band(3, 'high')).toBe('medium')
    expect(band(6, 'high')).toBe('high')
  })

  it('maxPossibleScore refleja solo indicadores habilitados', () => {
    const rules = createDefaultRules().map((rule) =>
      rule.code === 'IND09' ? { ...rule, enabled: false } : rule
    )
    const result = evaluate({ url: 'https://example.com/' }, config({ rules }))
    expect(result.maxPossibleScore).toBe(13)
  })

  it('CC03 fuerza bloqueo critico', () => {
    const result = evaluate(
      { url: 'http://login.example.test/', forms: [form()] },
      config()
    )
    expect(result.criticalConditions).toContain('CC03')
    expect(result.riskLevel).toBe('critical')
    expect(result.action).toBe('block')
  })

  it('CC01 homografo fuerza bloqueo aunque el score sea bajo', () => {
    const result = evaluate({ url: 'https://xn--pypal-4ve.test/' }, config())
    expect(result.criticalConditions).toContain('CC01')
    expect(result.action).toBe('block')
    expect(result.riskLevel).toBe('critical')
  })

  it('allowlist no anula condiciones criticas', () => {
    const result = evaluate(
      { url: 'http://login.example.test/', forms: [form()] },
      config({
        allowlist: [{ domain: 'login.example.test', listType: 'allow', includeSubdomains: true }],
      })
    )
    expect(result.listMatch).toBe('allowlist')
    expect(result.action).toBe('block')
  })

  it('blocklist tiene prioridad y no modifica el riesgo identificado', () => {
    const result = evaluate(
      { url: 'https://example.com/' },
      config({
        allowlist: [{ domain: 'example.com', listType: 'allow', includeSubdomains: true }],
        blocklist: [{ domain: 'example.com', listType: 'block', includeSubdomains: true }],
      })
    )
    expect(result.listMatch).toBe('blocklist')
    expect(result.action).toBe('block')
    expect(result.riskLevel).toBe('none')
  })

  it('proteccion desactivada no analiza', () => {
    const result = evaluate(
      { url: 'http://192.168.1.1/login', forms: [form()] },
      config({ protectionEnabled: false })
    )
    expect(result.action).toBe('allow')
    expect(result.indicators).toEqual([])
    expect(result.criticalConditions).toEqual([])
  })

  it('determinismo con la misma entrada', () => {
    const input: DetectionInput = {
      url: 'https://paypal-secure.top/',
      now: '2026-01-01T00:00:00.000Z',
    }
    expect(evaluate(input, config())).toEqual(evaluate(input, config()))
  })
})

describe('casos congelados CL01-CL10 y CS01-CS10', () => {
  const definitions = JSON.parse(
    readFileSync(resolve(__dirname, '../../../../tests/scenarios/definitions.json'), 'utf8')
  ) as {
    cases: Array<{
      id: string
      url: string
      redirectTo?: string
      form?: Record<string, unknown>
      injectForm?: Record<string, unknown>
      expected: {
        riskLevel: string
        action: string
        indicators: string[]
        criticalConditions: string[]
      }
    }>
  }

  for (const testCase of definitions.cases) {
    it(`${testCase.id}`, () => {
      const rawForm = testCase.form ?? testCase.injectForm
      const forms: FormInput[] = rawForm
        ? [
            {
              actionRaw: String(rawForm.action ?? ''),
              formActionRaw: rawForm.formAction ? String(rawForm.formAction) : undefined,
              method: String(rawForm.method ?? 'post'),
              formMethod: rawForm.formMethod ? String(rawForm.formMethod) : undefined,
              hasPassword: Boolean(rawForm.password),
              hasCredentialField: Boolean(rawForm.password),
            },
          ]
        : []
      const result = evaluate(
        { url: testCase.redirectTo ?? testCase.url, forms, now: '2026-01-01T00:00:00.000Z' },
        config()
      )
      expect(result.riskLevel).toBe(testCase.expected.riskLevel)
      expect(result.action).toBe(testCase.expected.action)
      expect(result.indicators.map((item) => item.code).sort()).toEqual(
        [...testCase.expected.indicators].sort()
      )
      expect(result.criticalConditions.sort()).toEqual(
        [...testCase.expected.criticalConditions].sort()
      )
    })
  }
})
