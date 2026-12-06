import {
  BRAND_TOKENS,
  CONTROL_OR_BIDI,
  INTENT_CATEGORIES,
  OFFICIAL_DOMAINS,
} from './lexicons'
import { toUnicode } from 'punycode/'
import {
  isOfficialDomain,
  levenshtein,
  parseUrlContext,
  scriptOf,
  skeleton,
  tokenizeHost,
} from './normalize'
import type {
  FormFeatures,
  FormInput,
  RawIndicator,
  Sensitivity,
  UrlContext,
} from './types'

export interface IndicatorOptions {
  tldCatalog: string[]
}

export interface Preliminary {
  raw: Record<string, RawIndicator>
  score: number
  level: 'none' | 'low' | 'medium' | 'high'
}

// IND07 y IND08 se calculan después de los indicadores estructurales
// porque su señal depende de las condiciones que ya se hayan detectado.
export function evaluateUrlIndicators(
  context: UrlContext,
  options: IndicatorOptions,
  enabledWeights: Record<string, number>,
  sensitivity: Sensitivity
): Preliminary {
  const raw: Record<string, RawIndicator> = {}
  raw.IND01 = indicatorLength(context)
  raw.IND02 = indicatorSubdomains(context)
  raw.IND03 = indicatorSpecialChars(context)
  raw.IND04 = indicatorIp(context)
  raw.IND05 = indicatorHttp(context)
  raw.IND06 = indicatorTld(context, options)
  raw.IND07 = indicatorImpersonation(context, raw)
  raw.IND08 = indicatorUnicode(context)
  const score = Object.values(raw).reduce(
    (total, item) => total + (item.active ? (enabledWeights[item.code] ?? 0) : 0),
    0
  )
  return { raw, score, level: band(score, sensitivity) }
}

// El análisis de formularios se limita a metadatos estructurales; no se
// leen valores introducidos por el usuario.
export function evaluateFormIndicator(
  context: UrlContext,
  forms: FormInput[],
  options: IndicatorOptions,
  enabledWeights: Record<string, number>,
  sensitivity: Sensitivity,
  preliminary: Preliminary
): { raw: RawIndicator; forms: FormFeatures[]; credentialHttp: boolean } {
  const features = forms.map((form) => buildFormFeatures(context, form, options, enabledWeights, sensitivity, preliminary))
  const credentialHttp = features.some(
    (form) => form.hasCredential && form.actionProtocol === 'http:'
  )
  const risky = features.filter((form) => formRisky(form, preliminary))
  return {
    raw: {
      code: 'IND09',
      active: risky.length > 0,
      reason:
        risky.length > 0
          ? `Formulario sensible con destino no confiable (${risky
              .map((form) => form.actionUrl)
              .slice(0, 2)
              .join(', ')})`
          : 'Sin formularios sensibles con destino estructuralmente riesgoso',
    },
    forms: features,
    credentialHttp,
  }
}

export function fuzzyBrandTyposquat(context: UrlContext): boolean {
  const label = context.registrableDomain.split('.')[0] ?? ''
  const normalized = skeleton(toUnicode(label))
  if (!normalized) return false
  for (const brand of BRAND_TOKENS) {
    if (isOfficialDomain(context.registrableDomain, OFFICIAL_DOMAINS[brand] ?? [])) {
      continue
    }
    if (normalized === brand || levenshtein(normalized, brand) <= 1) return true
  }
  return false
}

function indicatorLength(context: UrlContext): RawIndicator {
  const withoutHash = context.rawUrl.split('#')[0] ?? context.rawUrl
  return {
    code: 'IND01',
    active: withoutHash.length >= 150,
    reason:
      withoutHash.length >= 150
        ? `URL de ${withoutHash.length} caracteres (limite 150)`
        : 'Longitud de URL dentro del rango esperado',
  }
}

function indicatorSubdomains(context: UrlContext): RawIndicator {
  const count = context.subdomainLabels.length
  return {
    code: 'IND02',
    active: count >= 3,
    reason:
      count >= 3
        ? `${count} etiquetas de subdominio antes del dominio registrable`
        : 'Cantidad de subdominios dentro del rango esperado',
  }
}

function indicatorSpecialChars(context: UrlContext): RawIndicator {
  const reasons: string[] = []
  if (context.username || context.password) reasons.push('informacion de usuario en URL')
  const host = context.hostnameAscii
  if (host.includes('%') || host.includes('\\') || host.includes('@@')) reasons.push('caracteres anomalos en host')
  if (/\.{3,}/.test(host)) reasons.push('puntos repetidos en host')
  if (/-{3,}/.test(host)) reasons.push('secuencia de guiones en host')
  if ((host.match(/-/g) ?? []).length >= 5) reasons.push('exceso de guiones en host')
  if (host.split('.').some((label) => label.startsWith('-') || label.endsWith('-'))) {
    reasons.push('etiqueta con guion inicial o final')
  }
  const path = context.pathname
  const search = context.search
  const pathSearch = `${path}${search}`
  if (/%00|%5c/i.test(pathSearch)) reasons.push('codificacion nula o barra invertida')
  if (/%25[0-9a-f]{2}/i.test(pathSearch)) reasons.push('doble codificacion')
  if (/(%2e%2e|\.\.)(%2f|%5c|\/|\\)/i.test(pathSearch) || /(%2f|%5c|\/|\\)(%2e%2e|\.\.)/i.test(pathSearch)) {
    reasons.push('traversal de ruta')
  }
  if (/https?:\/\//i.test(pathSearch.slice(1))) reasons.push('URL embebida en ruta o consulta')
  if (/(%2f|%2e){2,}/i.test(pathSearch) && (/(\.\.|%2e%2e)/i.test(pathSearch) || /https?:\/\//i.test(pathSearch))) {
    reasons.push('codificacion repetida combinada con traversal')
  }
  if (/\?{2,}/.test(search) || /={3,}/.test(pathSearch) || /&{3,}/.test(search)) {
    reasons.push('delimitadores repetidos')
  }
  if (/\/\//.test(path)) reasons.push('barra doble en ruta')
  return {
    code: 'IND03',
    active: reasons.length > 0,
    reason:
      reasons.length > 0
        ? `Estructuras anomalas: ${Array.from(new Set(reasons)).join(', ')}`
        : 'Sin estructuras anomalas relevantes',
  }
}

function indicatorIp(context: UrlContext): RawIndicator {
  return {
    code: 'IND04',
    active: context.isIp,
    reason: context.isIp
      ? `Host es una direccion IPv${context.ipVersion ?? ''}`
      : 'Host expresado como nombre de dominio',
  }
}

function indicatorHttp(context: UrlContext): RawIndicator {
  return {
    code: 'IND05',
    active: context.protocol === 'http:',
    reason:
      context.protocol === 'http:'
        ? 'Navegacion sin HTTPS'
        : 'Navegacion mediante HTTPS',
  }
}

function indicatorTld(context: UrlContext, options: IndicatorOptions): RawIndicator {
  const suffix = context.publicSuffix.toLowerCase()
  const catalog = new Set(options.tldCatalog.map((item) => item.toLowerCase()))
  const active = Boolean(suffix) && catalog.has(suffix)
  return {
    code: 'IND06',
    active,
    reason: active
      ? `TLD .${suffix} presente en el catalogo configurable`
      : 'TLD fuera del catalogo configurable',
  }
}

// Una marca conocida solo se considera suplantación cuando la URL
// añade intención sensible o el dominio no pertenece a la marca.
function indicatorImpersonation(
  context: UrlContext,
  raw: Record<string, RawIndicator>
): RawIndicator {
  const hostTokens = tokenizeHost(context.hostnameAscii)
  const pathTokens = tokenizeText(context.pathname)
  const tokens = [...hostTokens, ...pathTokens]
  const intent = intentMatches(tokens)
  const brand = brandMatches(hostTokens)
  if (brand && intent.size > 0) {
    const official = isOfficialDomain(
      context.registrableDomain,
      OFFICIAL_DOMAINS[brand] ?? []
    )
    if (!official) {
      return {
        code: 'IND07',
        active: true,
        reason: `Marca ${brand} combinada con termino de intencion en dominio no oficial`,
      }
    }
  }
  if (!brand) {
    const strong =
      Boolean(raw.IND03?.active) ||
      Boolean(raw.IND05?.active) ||
      Boolean(raw.IND06?.active) ||
      Boolean(raw.IND04?.active)
    const strongWithoutPlainHttp =
      Boolean(raw.IND03?.active) ||
      Boolean(raw.IND06?.active) ||
      Boolean(raw.IND04?.active)
    if (
      (intent.size >= 2 && strong) ||
      (intent.size === 1 && strongWithoutPlainHttp)
    ) {
      return {
        code: 'IND07',
        active: true,
        reason: `Terminos de intencion (${Array.from(intent).join(', ')}) con senal contextual adicional`,
      }
    }
  }
  return {
    code: 'IND07',
    active: false,
    reason: 'Sin combinacion suficiente de marca e intencion',
  }
}

function indicatorUnicode(context: UrlContext): RawIndicator {
  const unicode = context.hostnameUnicode.toLowerCase()
  if (CONTROL_OR_BIDI.test(unicode)) {
    return {
      code: 'IND08',
      active: true,
      reason: 'Caracteres de control o bidireccionales en el dominio',
    }
  }
  const labels = unicode.split('.').filter(Boolean)
  const registrableLabel = context.registrableDomain.split('.')[0] ?? ''
  const unicodeRegistrable = toUnicode(registrableLabel)
  const scripts = new Set(
    Array.from(unicodeRegistrable)
      .map(scriptOf)
      .filter((script) => script !== 'Common')
  )
  const hasLatin = scripts.has('Latin')
  const hasOther = Array.from(scripts).some((script) => script !== 'Latin')
  if (hasLatin && hasOther) {
    return {
      code: 'IND08',
      active: true,
      reason: 'Mezcla de escritura latina y no latina en el dominio registrable',
    }
  }
  for (const label of labels) {
    const mapped = Array.from(label)
      .map((char) => confusableLetter(char))
      .filter(Boolean)
    if (mapped.length > 0 && hasLatin) {
      return {
        code: 'IND08',
        active: true,
        reason: 'Caracter confundible no latino en etiqueta con letras latinas',
      }
    }
  }
  const normalized = skeleton(unicodeRegistrable)
  for (const brand of BRAND_TOKENS) {
    if (isOfficialDomain(context.registrableDomain, OFFICIAL_DOMAINS[brand] ?? [])) {
      continue
    }
    if (normalized === brand || levenshtein(normalized, brand) <= 1) {
      return {
        code: 'IND08',
        active: true,
        reason: `Imitacion visual de la marca ${brand} mediante caracteres confundibles`,
      }
    }
  }
  return {
    code: 'IND08',
    active: false,
    reason: 'Sin mezclas de escritura ni imitacion visual relevante',
  }
}

// La acción puede ser relativa al documento o al iframe que contiene el
// formulario; se resuelve antes de comparar su destino real.
function buildFormFeatures(
  pageContext: UrlContext,
  form: FormInput,
  options: IndicatorOptions,
  enabledWeights: Record<string, number>,
  sensitivity: Sensitivity,
  preliminary: Preliminary
): FormFeatures {
  const actionRaw = (form.formActionRaw ?? form.actionRaw ?? '').trim()
  const method = (form.formMethod ?? form.method ?? 'get').toLowerCase()
  let actionUrl = pageContext.rawUrl
  let actionProtocol = pageContext.protocol
  let actionHost = pageContext.hostnameAscii
  let actionRegistrable = pageContext.registrableDomain
  let actionIsIp = pageContext.isIp
  let actionTldRisky = false
  let actionSchemeUnsafe = false
  let actionContext: UrlContext | null = pageContext
  if (actionRaw) {
    if (/^(javascript|data|blob):/i.test(actionRaw)) {
      actionSchemeUnsafe = true
      actionProtocol = actionRaw.split(':')[0]?.toLowerCase() + ':'
    } else {
      try {
        const resolved = new URL(actionRaw, pageContext.rawUrl)
        actionUrl = resolved.toString()
        actionProtocol = resolved.protocol
        actionContext = parseUrlContext(actionUrl)
        if (actionContext) {
          actionHost = actionContext.hostnameAscii
          actionRegistrable = actionContext.registrableDomain
          actionIsIp = actionContext.isIp
          const tld = actionContext.publicSuffix.toLowerCase()
          actionTldRisky = options.tldCatalog
            .map((item) => item.toLowerCase())
            .includes(tld)
        }
      } catch {
        actionSchemeUnsafe = true
      }
    }
  }
  const hasCredential =
    Boolean(form.hasPassword) ||
    Boolean(form.hasCredentialField) ||
    Boolean(form.hasOtp)
  const hasSensitiveAutocomplete = Boolean(form.hasSensitiveAutocomplete)
  const hasSensitiveField =
    hasCredential ||
    hasSensitiveAutocomplete ||
    Boolean(form.hasPaymentField) ||
    Boolean(form.hasIdentityField)
  const sameRegistrableDomain = actionIsIp
    ? actionHost === pageContext.hostnameAscii
    : actionRegistrable === pageContext.registrableDomain
  const actionPrelim = actionContext
    ? evaluateUrlIndicators(actionContext, options, enabledWeights, sensitivity)
    : null
  const actionRisk =
    Boolean(actionPrelim?.raw.IND04?.active) ||
    Boolean(actionPrelim?.raw.IND06?.active) ||
    Boolean(actionPrelim?.raw.IND07?.active) ||
    Boolean(actionPrelim?.raw.IND08?.active)
  // Los proveedores de identidad se aceptan como destino externo solo si
  // usan HTTPS y están en la lista de dominios oficiales.
  const officialIdp = isOfficialDomain(
    actionHost,
    (Object.values(OFFICIAL_DOMAINS).flat() as string[]).concat([
      'accounts.google.com',
      'login.microsoftonline.com',
      'login.live.com',
      'appleid.apple.com',
    ])
  )
  const crossOriginSuspicious =
    !sameRegistrableDomain &&
    !(actionProtocol === 'https:' && officialIdp) &&
    (actionRisk ||
      preliminary.level === 'medium' ||
      preliminary.level === 'high')
  const formActionDiverts =
    Boolean(form.formActionRaw) &&
    (actionIsIp ||
      actionProtocol === 'http:' ||
      actionSchemeUnsafe ||
      (!sameRegistrableDomain && actionRisk))
  return {
    actionRaw,
    actionUrl,
    actionProtocol,
    actionHostAscii: actionHost,
    actionRegistrableDomain: actionRegistrable,
    method,
    hasPassword: Boolean(form.hasPassword),
    hasCredential,
    hasSensitiveAutocomplete,
    hasSensitiveField,
    actionIsIp,
    actionTldRisky,
    sameRegistrableDomain,
    actionSchemeUnsafe,
    actionRisk,
    officialIdp,
    crossOriginSuspicious,
    formActionDiverts,
    pageContext,
  }
}

// Un formulario solo eleva el riesgo cuando contiene campos sensibles;
// el resto de formularios se ignora para no generar falsos positivos.
function formRisky(form: FormFeatures, preliminary: Preliminary): boolean {
  if (!form.hasSensitiveField) return false
  if (form.actionProtocol === 'http:') return true
  if (form.actionIsIp) return true
  if (form.actionSchemeUnsafe) return true
  if (form.hasCredential && form.method === 'get') return true
  if (form.crossOriginSuspicious) return true
  if (form.formActionDiverts) return true
  void preliminary
  return false
}

// Los umbrales son inclusivos por puntuación; el nivel alto no necesita
// una condición crítica para poder advertir o bloquear.
function band(score: number, sensitivity: Sensitivity): Preliminary['level'] {
  if (score <= 0) return 'none'
  if (sensitivity === 'low') {
    if (score <= 4) return 'low'
    if (score <= 8) return 'medium'
    return 'high'
  }
  if (sensitivity === 'high') {
    if (score <= 2) return 'low'
    if (score <= 5) return 'medium'
    return 'high'
  }
  if (score <= 3) return 'low'
  if (score <= 6) return 'medium'
  return 'high'
}

function intentMatches(tokens: string[]): Set<string> {
  const found = new Set<string>()
  const normalizedTokens = tokens.map((token) => skeleton(token))
  for (const [category, terms] of Object.entries(INTENT_CATEGORIES)) {
    for (const term of terms) {
      if (
        tokens.includes(term) ||
        normalizedTokens.includes(term) ||
        tokens.some((token) => token.includes(term) && token.length <= term.length + 4)
      ) {
        found.add(category)
        break
      }
    }
  }
  return found
}

function brandMatches(tokens: string[]): string | null {
  for (const token of tokens) {
    const normalized = skeleton(token)
    if (normalized.length < 4) continue
    for (const brand of BRAND_TOKENS) {
      if (normalized === brand || levenshtein(normalized, brand) <= 1) return brand
    }
  }
  return null
}

function tokenizeText(value: string): string[] {
  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    decoded = value
  }
  return decoded
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function confusableLetter(char: string): string | null {
  if (char.charCodeAt(0) <= 0x7f) return null
  const mapped = skeleton(char)
  if (!mapped) return null
  return /\p{Script=Latin}/u.test(char) ? null : mapped
}

export { parseUrlContext }
