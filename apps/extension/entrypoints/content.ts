import { defineContentScript } from 'wxt/utils/define-content-script'
import { browser } from 'wxt/browser'
import type { DetectionResult, FormInput } from '../src/engine'

const BLOCK_HOST = 'dom-block.test'
const REVEAL_TIMEOUT_MS = 4_000
const SCAN_DELAY_MS = 250

const isTop = window.top === window
let userAccepted = false
let overlayFontsLoaded = false

// El documento permanece oculto hasta que llega el veredicto; así no se
// muestra contenido sensible antes de que la protección pueda actuar.
const DOCUMENT_STYLE_PROPERTIES = ['visibility', 'background-color'] as const
type DocumentStyleProperty = (typeof DOCUMENT_STYLE_PROPERTIES)[number]
type SavedDocumentStyle = { value: string; priority: string } | null

const HIDDEN_DOCUMENT_STYLES: Record<DocumentStyleProperty, string> = {
  visibility: 'hidden',
  'background-color': '#0b1020',
}

let savedDocumentStyles: Record<
  DocumentStyleProperty,
  SavedDocumentStyle
> | null = null

type OverlayIcon =
  | 'shieldCheck'
  | 'shieldX'
  | 'triangle'
  | 'lock'
  | 'check'
  | 'info'

const OVERLAY_ICONS: Record<OverlayIcon, string> = {
  shieldCheck:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  shieldX:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m14.5 9.5-5 5"/><path d="m9.5 9.5 5 5"/></svg>',
  triangle:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  lock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>',
  info:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>',
}

const OVERLAY_TONES = {
  medium: {
    bg: '#f7ecd7',
    border: '#e6c995',
    ink: '#805212',
    solid: '#a8701b',
  },
  high: {
    bg: '#f7e5e2',
    border: '#e5b6b0',
    ink: '#832b26',
    solid: '#a83a33',
  },
} as const

function isGuardedNavigation(): boolean {
  if (location.hostname === BLOCK_HOST) return true
  try {
    return new URL(location.href).searchParams.get('wgdom') === '1'
  } catch {
    return false
  }
}

// Solo se restauran las propiedades que modificó WebGuard, respetando
// prioridades y valores previos del sitio.
function snapshotDocumentStyles(root: HTMLElement): void {
  if (savedDocumentStyles) return
  savedDocumentStyles = {
    visibility: null,
    'background-color': null,
  }
  for (const property of DOCUMENT_STYLE_PROPERTIES) {
    const value = root.style.getPropertyValue(property)
    savedDocumentStyles[property] = value
      ? { value, priority: root.style.getPropertyPriority(property) }
      : null
  }
}

function hideDocument(): void {
  if (!isTop) return
  const root = document.documentElement
  if (!root) return
  snapshotDocumentStyles(root)
  for (const property of DOCUMENT_STYLE_PROPERTIES) {
    root.style.setProperty(
      property,
      HIDDEN_DOCUMENT_STYLES[property],
      'important'
    )
  }
}

function revealDocument(): void {
  if (!isTop) return
  const root = document.documentElement
  if (!root) return
  const saved = savedDocumentStyles
  savedDocumentStyles = null
  if (!saved) return
  for (const property of DOCUMENT_STYLE_PROPERTIES) {
    const original = saved[property]
    if (original) {
      root.style.setProperty(property, original.value, original.priority)
    } else {
      root.style.removeProperty(property)
    }
  }
}

function findPasswordField(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>('input[type="password"]')
}

// Se usan atributos y nombres de campo, nunca los valores introducidos.
function inputSignals(input: HTMLInputElement): {
  credential: boolean
  autocomplete: boolean
  otp: boolean
  payment: boolean
  identity: boolean
} {
  const name = `${input.name} ${input.id}`.toLowerCase()
  const autocomplete = (input.getAttribute('autocomplete') ?? '').toLowerCase()
  const type = (input.getAttribute('type') ?? '').toLowerCase()
  return {
    credential:
      type === 'password' ||
      autocomplete.includes('current-password') ||
      autocomplete.includes('new-password') ||
      /pass|user|email|login/.test(name),
    autocomplete:
      autocomplete.includes('current-password') ||
      autocomplete.includes('new-password') ||
      autocomplete.includes('one-time-code') ||
      autocomplete.startsWith('cc-'),
    otp: autocomplete.includes('one-time-code') || /otp|token|code/.test(name),
    payment: autocomplete.startsWith('cc-') || /card|cvv|cvc/.test(name),
    identity: /dni|ssn|passport|identity/.test(name),
  }
}

// Se recogen únicamente características estructurales del formulario.
function collectForms(): FormInput[] {
  return Array.from(document.forms)
    .slice(0, 50)
    .map((form) => {
      const inputs = Array.from(form.querySelectorAll('input'))
      const submit = form.querySelector<
        HTMLButtonElement | HTMLInputElement
      >('button[type="submit"], input[type="submit"]')
      const password = inputs.find(
        (input) => input.getAttribute('type')?.toLowerCase() === 'password'
      )
      const signals = inputs.map((input) => inputSignals(input))
      return {
        actionRaw: form.getAttribute('action') ?? undefined,
        formActionRaw: submit?.getAttribute('formaction') ?? undefined,
        method: form.getAttribute('method') ?? undefined,
        formMethod: submit?.getAttribute('formmethod') ?? undefined,
        hasPassword: Boolean(password),
        hasCredentialField: signals.some((item) => item.credential),
        hasSensitiveAutocomplete: signals.some((item) => item.autocomplete),
        hasHiddenPassword:
          Boolean(password) &&
          password?.getAttribute('type')?.toLowerCase() === 'hidden',
        hasOtp: signals.some((item) => item.otp),
        hasPaymentField: signals.some((item) => item.payment),
        hasIdentityField: signals.some((item) => item.identity),
      }
    })
}

function applyStyles(
  element: HTMLElement | SVGElement,
  styles: Record<string, string>
): void {
  element.style.setProperty('all', 'initial', 'important')
  for (const [property, value] of Object.entries(styles)) {
    element.style.setProperty(property, value, 'important')
  }
}

function makeNode<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  styles: Record<string, string>,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  applyStyles(node, styles)
  if (text !== undefined) node.textContent = text
  return node
}

function iconNode(
  name: OverlayIcon,
  size: number,
  color: string
): HTMLElement {
  const holder = makeNode('span', {
    display: 'inline-flex',
    'align-items': 'center',
    'justify-content': 'center',
    width: `${size}px`,
    height: `${size}px`,
    'flex-shrink': '0',
    color,
  })
  holder.innerHTML = OVERLAY_ICONS[name]
  const svg = holder.querySelector('svg')
  if (svg) {
    svg.style.setProperty('width', `${size}px`, 'important')
    svg.style.setProperty('height', `${size}px`, 'important')
  }
  return holder
}

function brandMarkNode(size: number): HTMLElement {
  const holder = makeNode('span', {
    display: 'inline-flex',
    width: `${size}px`,
    height: `${Math.round(size * 1.1)}px`,
    'flex-shrink': '0',
    color: '#0a1b33',
  })
  holder.innerHTML =
    '<svg viewBox="0 0 32 36" fill="none"><path d="M16 1.8 30.2 6v11.3c0 8.3-5.7 13.6-14.2 16.9C7.5 30.9 1.8 25.6 1.8 17.3V6L16 1.8Z" fill="currentColor"/><path d="M10.1 18.1 14.2 22.2 22 14.4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const svg = holder.querySelector('svg')
  if (svg) {
    svg.style.setProperty('width', `${size}px`, 'important')
    svg.style.setProperty('height', `${Math.round(size * 1.1)}px`, 'important')
  }
  return holder
}

function brandNode(): HTMLElement {
  const wrap = makeNode('span', {
    display: 'inline-flex',
    'align-items': 'center',
    gap: '9px',
  })
  wrap.append(
    brandMarkNode(25),
    makeNode(
      'span',
      {
        'font-size': '17px',
        'font-weight': '660',
        'letter-spacing': '-0.04em',
        'line-height': '1',
        color: '#0a1b33',
      },
      'WebGuard'
    )
  )
  return wrap
}

function badgeNode(
  text: string,
  tone: keyof typeof OVERLAY_TONES
): HTMLElement {
  const colors = OVERLAY_TONES[tone]
  return makeNode(
    'span',
    {
      display: 'inline-flex',
      'align-items': 'center',
      width: 'max-content',
      padding: '4px 8px',
      border: `1px solid ${colors.border}`,
      'border-radius': '999px',
      background: colors.bg,
      color: colors.ink,
      'font-size': '11px',
      'font-weight': '570',
      'line-height': '1.1',
      'white-space': 'nowrap',
    },
    text
  )
}

function riskLabel(risk: string): string {
  return (
    {
      none: 'Sin riesgo',
      low: 'Riesgo bajo',
      medium: 'Riesgo medio',
      high: 'Riesgo alto',
      critical: 'Riesgo crítico',
    }[risk] ?? risk
  )
}

function isHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

const ACCENT_FIXES: Record<string, string> = {
  navegacion: 'navegación',
  proteccion: 'protección',
  puntuacion: 'puntuación',
  autenticacion: 'autenticación',
  configuracion: 'configuración',
  autorizacion: 'autorización',
  verificacion: 'verificación',
  sincronizacion: 'sincronización',
  direccion: 'dirección',
  contrasena: 'contraseña',
  numero: 'número',
  tambien: 'también',
  aqui: 'aquí',
  asi: 'así',
  publico: 'público',
  categoria: 'categoría',
  metodo: 'método',
  accion: 'acción',
  excepcion: 'excepción',
  analisis: 'análisis',
  critico: 'crítico',
  critica: 'crítica',
  telefono: 'teléfono',
  pagina: 'página',
  limite: 'límite',
  termino: 'término',
  intencion: 'intención',
  catalogo: 'catálogo',
  anomala: 'anómala',
  suplantacion: 'suplantación',
  expiro: 'expiró',
  recibio: 'recibió',
  valido: 'válido',
  pestana: 'pestaña',
  revision: 'revisión',
  informacion: 'información',
  sesion: 'sesión',
  version: 'versión',
  decision: 'decisión',
  opcion: 'opción',
  aplicacion: 'aplicación',
  evaluacion: 'evaluación',
  deteccion: 'detección',
  conexion: 'conexión',
  expiracion: 'expiración',
  duracion: 'duración',
  calificacion: 'calificación',
  notificacion: 'notificación',
  pais: 'país',
  dias: 'días',
  condicion: 'condición',
}

function humanizeWord(word: string): string {
  const fixed = ACCENT_FIXES[word.toLowerCase()]
  if (!fixed) return word
  return word.charAt(0) === word.charAt(0).toUpperCase()
    ? fixed.charAt(0).toUpperCase() + fixed.slice(1)
    : fixed
}

function humanizeText(value: string): string {
  return String(value || '')
    .replace(/\bRiesgo none\b/g, 'Sin riesgo')
    .replace(/\bRiesgo low\b/g, 'Riesgo bajo')
    .replace(/\bRiesgo medium\b/g, 'Riesgo medio')
    .replace(/\bRiesgo high\b/g, 'Riesgo alto')
    .replace(/\bRiesgo critical\b/g, 'Riesgo crítico')
    .replace(/\b[A-Za-z]+\b/g, humanizeWord)
}

function humanizeReason(value: string): string {
  return humanizeText(value)
}

function ensureOverlayFonts(): void {
  if (overlayFontsLoaded) return
  overlayFontsLoaded = true
  try {
    const sans = new FontFace(
      'WebGuard Sans',
      `url("${browser.runtime.getURL('/fonts/schibsted-grotesk-latin-wght-normal.woff2')}") format("woff2-variations")`,
      { weight: '100 900' }
    )
    const mono = new FontFace(
      'WebGuard Mono',
      `url("${browser.runtime.getURL('/fonts/ibm-plex-mono-latin-400-normal.woff2')}") format("woff2")`,
      { weight: '400' }
    )
    document.fonts.add(sans)
    document.fonts.add(mono)
    void sans.load().catch(() => undefined)
    void mono.load().catch(() => undefined)
  } catch {
    // Si el navegador no permite cargar la fuente, se usa el fallback local.
  }
}

function renderOverlay(result: DetectionResult, allowContinue: boolean): void {
  if (!isTop) return
  const root = document.documentElement
  if (!root) return
  ensureOverlayFonts()
  document.querySelector('[data-webguard-overlay]')?.remove()

  const warn = result.action === 'warn'
  const toneName = warn ? 'medium' : 'high'
  const tone = OVERLAY_TONES[toneName]
  const sans =
    "'WebGuard Sans', 'Schibsted Grotesk Variable', 'Segoe UI', sans-serif"
  const mono = "'WebGuard Mono', 'IBM Plex Mono', 'Consolas', monospace"
  const max = result.maxPossibleScore || 0
  const percent =
    max > 0 ? Math.min(100, Math.round((result.score / max) * 100)) : 0
  const secure = isHttpsUrl(result.reducedUrl || location.href)

  const overlay = makeNode('div', {
    position: 'fixed',
    inset: '0',
    'z-index': '2147483647',
    display: 'flex',
    'align-items': 'center',
    'justify-content': 'center',
    overflow: 'auto',
    padding: '24px',
    background: 'rgba(244, 246, 250, 0.98)',
    color: '#0b1424',
    'font-family': sans,
    'font-size': '14px',
    'line-height': '1.55',
    'text-align': 'left',
    visibility: 'visible',
  })
  overlay.setAttribute('data-webguard-overlay', result.action)
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-labelledby', 'wg-overlay-title')

  const card = makeNode('div', {
    display: 'block',
    width: '100%',
    'max-width': '640px',
    background: '#ffffff',
    border: '1px solid #dee5f0',
    'border-top': `4px solid ${tone.solid}`,
    'border-radius': '16px',
    'box-shadow': '0 24px 64px rgba(6, 19, 38, 0.22)',
    padding: '24px',
    color: '#0b1424',
    'font-family': sans,
    'font-size': '14px',
    'line-height': '1.55',
    'text-align': 'left',
  })

  const header = makeNode('div', {
    display: 'flex',
    'align-items': 'center',
    'justify-content': 'space-between',
    gap: '12px',
    'margin-bottom': '16px',
  })
  const context = makeNode('span', {
    display: 'inline-flex',
    'align-items': 'center',
    gap: '6px',
    height: '26px',
    padding: '0 9px',
    border: `1px solid ${tone.border}`,
    'border-radius': '999px',
    background: tone.bg,
    color: tone.ink,
    'font-size': '11px',
    'font-weight': '560',
    'line-height': '1',
    'white-space': 'nowrap',
  })
  context.append(
    iconNode(warn ? 'triangle' : 'shieldX', 13, tone.ink),
    document.createTextNode(
      warn ? 'Advertencia de seguridad' : 'Bloqueo de seguridad'
    )
  )
  header.append(brandNode(), context)

  const banner = makeNode('div', {
    display: 'flex',
    'align-items': 'center',
    gap: '9px',
    padding: '10px 12px',
    border: `1px solid ${tone.border}`,
    'border-radius': '9px',
    background: tone.bg,
    'margin-bottom': '16px',
  })
  banner.append(
    iconNode(warn ? 'triangle' : 'shieldX', 15, tone.ink),
    makeNode(
      'span',
      {
        flex: '1',
        color: '#253247',
        'font-size': '12px',
        'font-weight': '570',
      },
      warn ? 'Advertencia de seguridad' : 'Navegación bloqueada'
    ),
    badgeNode(riskLabel(result.riskLevel), toneName)
  )

  const title = makeNode(
    'h1',
    {
      display: 'block',
      margin: '0 0 10px',
      color: '#0b1424',
      'font-size': '29px',
      'font-weight': '650',
      'line-height': '1.08',
      'letter-spacing': '-0.04em',
    },
    warn
      ? 'Este sitio puede poner en riesgo tus datos'
      : 'WebGuard bloqueó esta navegación'
  )
  title.id = 'wg-overlay-title'

  const detail = makeNode(
    'p',
    {
      display: 'block',
      margin: '0 0 15px',
      color: '#5d6b80',
      'font-size': '13.5px',
      'line-height': '1.6',
    },
    humanizeReason(result.actionReason) ||
      (warn
        ? 'Se detectaron señales que requieren tu revisión antes de continuar.'
        : 'La evaluación bloqueó esta navegación para proteger tus datos.')
  )

  const plate = makeNode('div', {
    display: 'flex',
    'align-items': 'center',
    gap: '10px',
    padding: '10px 12px',
    border: '1px solid #dee5f0',
    'border-radius': '9px',
    background: '#f8fafd',
    'margin-bottom': '10px',
  })
  const plateCopy = makeNode('span', {
    display: 'flex',
    'flex-direction': 'column',
    gap: '1px',
    'min-width': '0',
    flex: '1',
  })
  plateCopy.append(
    makeNode(
      'span',
      {
        color: '#637187',
        'font-family': mono,
        'font-size': '9px',
        'font-weight': '500',
        'letter-spacing': '0.06em',
        'text-transform': 'uppercase',
      },
      'Dominio evaluado'
    ),
    makeNode(
      'strong',
      {
        overflow: 'hidden',
        color: '#253247',
        'font-size': '14px',
        'font-weight': '590',
        'line-height': '1.3',
        'text-overflow': 'ellipsis',
        'white-space': 'nowrap',
      },
      result.domain || location.hostname
    ),
    makeNode(
      'span',
      {
        overflow: 'hidden',
        color: '#5d6b80',
        'font-family': mono,
        'font-size': '10px',
        'line-height': '1.35',
        'text-overflow': 'ellipsis',
        'white-space': 'nowrap',
      },
      `${result.reducedUrl}${result.path}`
    )
  )
  plate.append(
    iconNode('lock', 16, '#5d6b80'),
    plateCopy,
    makeNode(
      'span',
      {
        display: 'inline-flex',
        'align-items': 'center',
        height: '21px',
        padding: '0 7px',
        'border-radius': '4px',
        background: secure ? '#e4f0e8' : '#f7e5e2',
        color: secure ? '#1e5c3f' : '#832b26',
        'font-family': mono,
        'font-size': '9.5px',
        'font-weight': '500',
        'flex-shrink': '0',
      },
      secure ? 'HTTPS' : 'HTTP'
    )
  )

  const scoreRow = makeNode('div', {
    display: 'flex',
    'align-items': 'center',
    gap: '12px',
    padding: '10px 12px',
    border: '1px solid #dee5f0',
    'border-radius': '9px',
    background: '#f8fafd',
    'margin-bottom': '14px',
  })
  const track = makeNode('div', {
    position: 'relative',
    flex: '1',
    height: '7px',
    overflow: 'hidden',
    'border-radius': '99px',
    background: '#e9edf5',
  })
  track.append(
    makeNode('span', {
      display: 'block',
      height: '100%',
      width: `${percent}%`,
      'border-radius': '99px',
      background: tone.solid,
    })
  )
  scoreRow.append(
    makeNode(
      'span',
      {
        color: '#5d6b80',
        'font-family': mono,
        'font-size': '9px',
        'font-weight': '500',
        'letter-spacing': '0.05em',
        'text-transform': 'uppercase',
        'flex-shrink': '0',
      },
      'Riesgo'
    ),
    track,
    makeNode(
      'span',
      {
        color: '#253247',
        'font-family': mono,
        'font-size': '15px',
        'font-weight': '500',
        'line-height': '1',
        'flex-shrink': '0',
      },
      `${result.score}/${max}`
    )
  )

  const findings = makeNode('div', {
    display: 'flex',
    'flex-direction': 'column',
    gap: '6px',
  })
  findings.append(
    makeNode(
      'h2',
      {
        display: 'block',
        margin: '0 0 2px',
        color: '#0b1424',
        'font-size': '13px',
        'font-weight': '630',
        'letter-spacing': '-0.01em',
      },
      'Indicadores detectados'
    )
  )

  const findingRows: Array<{
    code: string
    name: string
    reason: string
    points: string
  }> = result.indicators.map((item) => ({
    code: item.code,
    name: humanizeText(item.name),
    reason: humanizeText(item.reason),
    points: `+${item.weight}`,
  }))
  for (const code of result.criticalConditions) {
    findingRows.push({
      code,
      name: 'Condición crítica',
      reason: 'El motor marcó esta condición como crítica.',
      points: 'crítico',
    })
  }

  if (findingRows.length === 0) {
    findings.append(
      makeNode(
        'p',
        {
          margin: '0',
          padding: '9px 10px',
          border: '1px dashed #c9d4e4',
          'border-radius': '7px',
          color: '#5d6b80',
          'font-size': '11.5px',
        },
        'Sin indicadores detallados.'
      )
    )
  } else {
    for (const item of findingRows) {
      const row = makeNode('div', {
        display: 'flex',
        'align-items': 'flex-start',
        gap: '8px',
        padding: '8px 9px',
        border: '1px solid #dee5f0',
        'border-radius': '7px',
        background: '#ffffff',
      })
      const body = makeNode('span', {
        display: 'flex',
        'flex-direction': 'column',
        gap: '1px',
        'min-width': '0',
        flex: '1',
      })
      body.append(
        makeNode(
          'span',
          {
            color: '#253247',
            'font-size': '11.5px',
            'font-weight': '560',
            'line-height': '1.35',
          },
          item.name
        ),
        makeNode(
          'span',
          {
            color: '#5d6b80',
            'font-size': '10.5px',
            'line-height': '1.45',
          },
          item.reason
        )
      )
      row.append(
        makeNode(
          'span',
          {
            'flex-shrink': '0',
            padding: '2px 5px',
            'border-radius': '4px',
            background: '#e9edf5',
            color: '#5d6b80',
            'font-family': mono,
            'font-size': '9.5px',
            'font-weight': '500',
          },
          item.code
        ),
        body,
        makeNode(
          'span',
          {
            'flex-shrink': '0',
            color: tone.ink,
            'font-family': mono,
            'font-size': '10px',
            'font-weight': '500',
          },
          item.points
        )
      )
      findings.append(row)
    }
  }

  const actions = makeNode('div', {
    display: 'flex',
    'align-items': 'center',
    'flex-wrap': 'wrap',
    gap: '8px',
    'margin-top': '18px',
  })
  const buttonBase: Record<string, string> = {
    display: 'inline-flex',
    'align-items': 'center',
    'justify-content': 'center',
    gap: '7px',
    'min-height': '42px',
    padding: '0 16px',
    border: '1px solid #c9d4e4',
    'border-radius': '8px',
    background: '#ffffff',
    color: '#253247',
    'font-family': sans,
    'font-size': '13px',
    'font-weight': '570',
    'line-height': '1',
    cursor: 'pointer',
    'white-space': 'nowrap',
  }
  const back = makeNode('button', buttonBase, 'Volver atrás')
  back.type = 'button'
  back.addEventListener('click', () => history.back())
  actions.append(back)

  if (allowContinue) {
    const next = makeNode(
      'button',
      {
        ...buttonBase,
        border: `1px solid ${tone.solid}`,
        background: '#2563eb',
        color: '#ffffff',
      },
      'Continuar bajo mi responsabilidad'
    )
    next.type = 'button'
    next.addEventListener('click', () => {
      userAccepted = true
      overlay.remove()
      revealDocument()
      void browser.runtime.sendMessage({
        type: 'USER_DECISION',
        decision: 'warned',
        url: location.href,
      })
    })
    actions.append(next)
  }

  const note = makeNode(
    'p',
    {
      display: 'block',
      margin: '14px 0 0',
      'padding-top': '12px',
      border: '0',
      'border-top': '1px solid #dee5f0',
      color: '#5d6b80',
      'font-size': '10.5px',
      'line-height': '1.5',
    },
    warn
      ? 'La autorización es temporal, válida solo para esta pestaña y navegación, y se invalida si el contexto cambia o si una reevaluación detecta riesgo alto o crítico.'
      : 'Esta pantalla no ofrece continuar hacia el contenido bloqueado. Si crees que es un error, revisa la configuración de protección o contacta al responsable del entorno.'
  )

  card.append(header, banner, title, detail, plate, scoreRow, findings, actions, note)
  overlay.append(card)
  root.append(overlay)
  revealDocument()
}

function blockTestHost(reason: string): void {
  if (!isTop) return
  const result: DetectionResult = {
    domain: location.hostname,
    reducedUrl: location.origin,
    path: location.pathname,
    score: 1,
    maxPossibleScore: 16,
    sensitivity: 'balanced',
    riskLevel: 'low',
    action: 'block',
    indicators: [],
    criticalConditions: [],
    listMatch: 'none',
    stage: 'dom',
    analyzedAt: new Date().toISOString(),
    configVersion: 1,
    actionReason: reason,
  }
  renderOverlay(result, false)
  void browser.runtime.sendMessage({
    type: 'DOM_BLOCKED',
    url: location.href,
    reason,
  })
}

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_start',
  allFrames: true,
  main() {
    const storedProtection = (value: unknown): boolean | null => {
      if (!value || typeof value !== 'object') return null
      const enabled = (value as { protectionEnabled?: unknown })
        .protectionEnabled
      return typeof enabled === 'boolean' ? enabled : null
    }

    // En iframes solo se observan formularios; el overlay y el bloqueo visual
    // se aplican en el frame principal.
    if (!isTop) {
      let paused = false
      let lastSignature = ''
      let observer: MutationObserver | null = null

      const sendForms = (): void => {
        if (paused) return
        const forms = collectForms()
        const signature = JSON.stringify(forms)
        if (signature === lastSignature) return
        lastSignature = signature
        void browser.runtime
          .sendMessage({ type: 'PAGE_FORMS', url: location.href, forms })
          .catch(() => undefined)
      }

      const stop = (): void => {
        observer?.disconnect()
        observer = null
      }

      const start = (): void => {
        if (paused || observer) return
        sendForms()
        observer = new MutationObserver(sendForms)
        observer.observe(document.documentElement ?? document, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [
            'type',
            'name',
            'id',
            'autocomplete',
            'action',
            'formaction',
            'formmethod',
            'method',
          ],
        })
      }

      const setPaused = (nextPaused: boolean): void => {
        if (paused === nextPaused) return
        paused = nextPaused
        lastSignature = ''
        if (paused) {
          stop()
        } else {
          start()
        }
      }

      void (async () => {
        try {
          const stored = await browser.storage.local.get('wgConfig')
          paused = storedProtection(stored.wgConfig) === false
        } catch {
          // Sin configuración local seguimos con protección activa.
        }
        if (!paused) {
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', start, { once: true })
          } else {
            start()
          }
        }
      })()

      browser.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes.wgConfig) return
        const enabled = storedProtection(changes.wgConfig.newValue)
        if (enabled !== null) setPaused(!enabled)
      })
      return
    }

    const guarded = isGuardedNavigation()
    let paused = false
    let finished = false
    let lastSignature = ''
    let revealTimer: ReturnType<typeof setTimeout> | null = null
    let scanTimer: ReturnType<typeof setTimeout> | null = null
    let observer: MutationObserver | null = null

    const clearRevealTimer = (): void => {
      if (revealTimer) {
        clearTimeout(revealTimer)
        revealTimer = null
      }
    }

    const finish = (): void => {
      finished = true
      clearRevealTimer()
    }

    const reveal = (): void => {
      if (finished) return
      finish()
      revealDocument()
    }

    const revealAllowed = (): void => {
      if (finished) return
      clearRevealTimer()
      revealDocument()
    }

    const showResult = (result: DetectionResult): void => {
      if (paused || finished || userAccepted) return
      if (result.action === 'allow') {
        revealAllowed()
        return
      }
      finish()
      renderOverlay(result, result.action === 'warn')
    }

    const stopObserver = (): void => {
      observer?.disconnect()
      observer = null
    }

    const sendForms = (): void => {
      if (paused || finished || userAccepted) return
      const forms = collectForms()
      const signature = JSON.stringify(forms)
      if (signature === lastSignature) return
      lastSignature = signature
      void browser.runtime
        .sendMessage({ type: 'PAGE_FORMS', url: location.href, forms })
        .catch(() => undefined)
    }

    const scheduleScan = (): void => {
      if (paused || finished || userAccepted) return
      if (scanTimer) clearTimeout(scanTimer)
      scanTimer = setTimeout(sendForms, SCAN_DELAY_MS)
    }

    const checkGuarded = (): void => {
      if (paused || finished || userAccepted) return
      if (findPasswordField()) {
        finished = true
        blockTestHost('dominio-de-prueba-dom')
        return
      }
      sendForms()
    }

    // Los formularios pueden aparecer o cambiar después de la carga; el
    // observer vuelve a enviar la firma solo cuando cambia algo relevante.
    const startObserver = (): void => {
      if (paused || observer) return
      observer = new MutationObserver(() => {
        if (guarded) {
          checkGuarded()
        } else {
          scheduleScan()
        }
      })
      observer.observe(document.documentElement ?? document, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'type',
          'name',
          'id',
          'autocomplete',
          'action',
          'formaction',
          'formmethod',
          'method',
        ],
      })
    }

    const startScanning = (): void => {
      if (paused) return
      sendForms()
      startObserver()
    }

    const startWhenReady = (callback: () => void): void => {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', callback, { once: true })
      } else {
        callback()
      }
    }

    const startProtection = (): void => {
      if (paused) return
      if (guarded) {
        startWhenReady(checkGuarded)
        startObserver()
        return
      }
      startWhenReady(startScanning)
    }

    const pauseProtection = (): void => {
      if (paused) return
      paused = true
      finished = true
      userAccepted = false
      stopObserver()
      clearRevealTimer()
      if (scanTimer) {
        clearTimeout(scanTimer)
        scanTimer = null
      }
      document.querySelector('[data-webguard-overlay]')?.remove()
      revealDocument()
      lastSignature = ''
    }

    const resumeProtection = (): void => {
      if (!paused) return
      paused = false
      finished = false
      userAccepted = false
      lastSignature = ''
      hideDocument()
      clearRevealTimer()
      revealTimer = setTimeout(() => {
        revealTimer = null
        if (paused || finished || userAccepted) return
        if (guarded) {
          if (findPasswordField()) {
            finished = true
            blockTestHost('dominio-de-prueba-dom')
            return
          }
          reveal()
          return
        }
        revealAllowed()
      }, REVEAL_TIMEOUT_MS)
      startProtection()
    }

    // Si el service worker no responde, el documento se revela para no dejar
    // la pestaña bloqueada indefinidamente.
    hideDocument()
    revealTimer = setTimeout(() => {
      revealTimer = null
      if (paused || finished || userAccepted) return
      if (guarded) {
        if (findPasswordField()) {
          finished = true
          blockTestHost('dominio-de-prueba-dom')
          return
        }
        reveal()
        return
      }
      revealAllowed()
    }, REVEAL_TIMEOUT_MS)

    void (async () => {
      let enabled: boolean | null = null
      try {
        const stored = await browser.storage.local.get('wgConfig')
        enabled = storedProtection(stored.wgConfig)
      } catch {
        // Sin configuracion local seguimos con proteccion activa.
      }
      if (enabled === false) {
        pauseProtection()
        return
      }
      startProtection()
    })()

    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes.wgConfig) return
      const enabled = storedProtection(changes.wgConfig.newValue)
      if (enabled === null) return
      if (enabled) {
        resumeProtection()
      } else {
        pauseProtection()
      }
    })

    browser.runtime.onMessage.addListener((message) => {
      if (!isTop || !message || message.type !== 'PAGE_RESULT') return
      const result = message.result as DetectionResult | undefined
      if (!result) return
      showResult(result)
    })
  },
})
