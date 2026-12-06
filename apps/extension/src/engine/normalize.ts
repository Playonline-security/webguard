import { parse as parseDomain } from 'tldts'
import { toUnicode } from 'punycode/'
import { CONFUSABLES, LEET_CONFUSABLES } from './lexicons'
import type { DomainEntry, UrlContext } from './types'

// La ruta se recorta para acotar el tamaño de los eventos; el límite
// coincide con el que aplica la API al validar el payload.
const MAX_PATH = 1024
const REDACTED = '[redactado]'
const SENSITIVE_KEY = /(token|session|auth|key|secret|password|pwd|reset|invite|code)/i
const JWT = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LONG_TOKEN = /^[A-Za-z0-9_.-]{24,}$/
const CARD_LIKE = /^\d{13,19}$/
const KEY_VALUE = /^[A-Za-z0-9_.-]+=[^&]+$/

// Convierte el host a su forma ASCII punycode para comparar y evaluar
// sin depender de cómo el navegador represente el dominio.
export function normalizeDomain(input: string): string {
  let value = input.trim().toLowerCase()
  if (!value) return ''
  if (value.includes('://')) {
    try {
      value = new URL(value).hostname
    } catch {
      return ''
    }
  }
  value = value.replace(/^\[/, '').replace(/\]$/, '')
  value = value.replace(/:\d+$/, '')
  value = value.replace(/\.+$/, '')
  if (!value || hasControlOrSpace(value)) return ''
  try {
    value = toUnicode(value)
    value = value
      .split('.')
      .map((label) => label.normalize('NFKC'))
      .join('.')
    const ascii = value
      .split('.')
      .map((label) => {
        if (!label) return label
        try {
          return new URL(`http://${label}.invalid/`).hostname.replace(/\.invalid$/, '')
        } catch {
          return label
        }
      })
      .join('.')
    return ascii.toLowerCase()
  } catch {
    return ''
  }
}

// El dominio registrable se obtiene de la Public Suffix List; así
// subdominios y sufijos públicos no se confunden con la marca.
export function parseUrlContext(rawUrl: string): UrlContext | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const rawHost = url.hostname.toLowerCase().replace(/\.+$/, '')
  if (!rawHost || rawHost.length > 253 || hasControlOrSpace(rawHost)) return null
  const isBracketIpv6 = rawHost.startsWith('[') && rawHost.endsWith(']')
  const hostnameAscii = isBracketIpv6 ? rawHost.slice(1, -1) : rawHost
  const ipVersion = detectIpVersion(hostnameAscii)
  const isIp = ipVersion !== undefined
  const parsed = parseDomain(hostnameAscii, { allowPrivateDomains: true })
  const registrableDomain = isIp ? hostnameAscii : (parsed.domain ?? hostnameAscii)
  const publicSuffix = isIp ? '' : (parsed.publicSuffix ?? lastLabel(hostnameAscii))
  const subdomain = isIp ? null : parsed.subdomain
  const subdomainLabels = subdomain ? subdomain.split('.').filter(Boolean) : []
  let hostnameUnicode = hostnameAscii
  try {
    hostnameUnicode = toUnicode(hostnameAscii)
  } catch {
    hostnameUnicode = hostnameAscii
  }
  return {
    rawUrl,
    protocol: url.protocol,
    hostnameAscii,
    hostnameUnicode,
    registrableDomain,
    publicSuffix,
    subdomainLabels,
    username: url.username,
    password: url.password,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    isIp,
    ipVersion,
  }
}

// Se descartan query y fragmento porque pueden contener datos del
// usuario; solo se conserva el host y una ruta saneada.
export function buildReducedUrl(context: UrlContext): string {
  const port = defaultPort(context.protocol)
  const url = new URL(context.rawUrl)
  const host = url.host
  void port
  return `${context.protocol}//${host}${sanitizePath(context.pathname)}`
}

// Los valores opacos (tokens, correos, identificadores) se sustituyen
// por un marcador para no persistir datos sensibles en los eventos.
export function sanitizePath(pathname: string): string {
  const segments = pathname.split('/').map((segment) => {
    if (!segment) return segment
    let decoded = segment
    try {
      decoded = decodeURIComponent(segment)
    } catch {
      decoded = segment
    }
    if (
      JWT.test(decoded) ||
      EMAIL.test(decoded) ||
      UUID.test(decoded) ||
      CARD_LIKE.test(decoded) ||
      LONG_TOKEN.test(decoded) ||
      (KEY_VALUE.test(decoded) && SENSITIVE_KEY.test(decoded.split('=')[0] ?? '')) ||
      decoded.length > 128
    ) {
      return REDACTED
    }
    return segment
  })
  return segments.join('/').slice(0, MAX_PATH)
}

export function domainMatches(
  hostname: string,
  entry: string,
  includeSubdomains: boolean
): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '')
  const base = normalizeDomain(entry)
  if (!base) return false
  if (host === base) return true
  return includeSubdomains && host.endsWith(`.${base}`)
}

// El bloqueo tiene prioridad sobre una excepción para evitar que una
// entrada de la lista de permitidos anule una denegación explícita.
export function findListMatch(
  hostname: string,
  entries: DomainEntry[]
): 'none' | 'allowlist' | 'blocklist' {
  let allow = false
  for (const entry of entries) {
    if (!domainMatches(hostname, entry.domain, entry.includeSubdomains)) continue
    if (entry.listType === 'block') return 'blocklist'
    if (entry.listType === 'allow') allow = true
  }
  return allow ? 'allowlist' : 'none'
}

export function isOfficialDomain(host: string, domains: string[]): boolean {
  const normalized = normalizeDomain(host)
  return domains.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`)
  )
}

export function detectIpVersion(host: string): 4 | 6 | undefined {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number)
    if (parts.every((part) => part >= 0 && part <= 255)) return 4
    return undefined
  }
  if (host.includes(':')) {
    try {
      const parsed = new URL(`http://[${host}]/`)
      if (parsed.hostname.length > 2) return 6
    } catch {
      return undefined
    }
  }
  return undefined
}

export function skeleton(value: string): string {
  return Array.from(value.normalize('NFKC').toLowerCase())
    .map((char) => CONFUSABLES[char] ?? LEET_CONFUSABLES[char] ?? char)
    .filter((char) => /[a-z0-9]/.test(char))
    .join('')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  const current = new Array<number>(b.length + 1)
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost
      )
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j] ?? 0
  }
  return previous[b.length] ?? 0
}

export function tokenizeHost(hostname: string): string[] {
  return hostname
    .toLowerCase()
    .split(/[._-]+/)
    .filter(Boolean)
}

export function scriptOf(char: string): string {
  if (/\p{Script=Latin}/u.test(char)) return 'Latin'
  if (/\p{Script=Cyrillic}/u.test(char)) return 'Cyrillic'
  if (/\p{Script=Greek}/u.test(char)) return 'Greek'
  if (/\p{Script=Han}/u.test(char)) return 'Han'
  if (/\p{Script=Hiragana}/u.test(char)) return 'Hiragana'
  if (/\p{Script=Katakana}/u.test(char)) return 'Katakana'
  if (/\p{Script=Arabic}/u.test(char)) return 'Arabic'
  if (/\p{Script=Hebrew}/u.test(char)) return 'Hebrew'
  if (/\p{Script=Devanagari}/u.test(char)) return 'Devanagari'
  return 'Common'
}

function hasControlOrSpace(value: string): boolean {
  return /\s/.test(value) || Array.from(value).some((char) => char.charCodeAt(0) < 0x20)
}

function lastLabel(hostname: string): string {
  const labels = hostname.split('.')
  return labels[labels.length - 1] ?? ''
}

function defaultPort(protocol: string): string {
  return protocol === 'https:' ? '443' : '80'
}
