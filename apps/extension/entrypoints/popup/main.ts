import { browser } from 'wxt/browser'
import type {
  StatusSnapshot,
  TabStateSnapshot,
} from '../../src/runtime/types'

type IconName =
  | 'shieldCheck'
  | 'shieldX'
  | 'shieldOff'
  | 'triangle'
  | 'lock'
  | 'unlock'
  | 'check'
  | 'chevron'
  | 'loader'
  | 'info'

type Tone = 'safe' | 'medium' | 'high' | 'off'
type ViewKind =
  | 'loading'
  | 'idle'
  | 'safe'
  | 'warning'
  | 'blocked'
  | 'disabled'
  | 'error'

interface CheckItem {
  text: string
  tone: Tone
}

interface StateModel {
  kind: Exclude<ViewKind, 'loading' | 'error'>
  tone: Tone
  icon: IconName
  kicker: string
  title: string
  copy: string
  showRisk: boolean
  showSite: boolean
  showScore: boolean
  checks: CheckItem[]
  actions: 'warning' | 'blocked' | 'disabled' | 'none'
}

const ICONS: Record<IconName, string> = {
  shieldCheck:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  shieldX:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m14.5 9.5-5 5"/><path d="m9.5 9.5 5 5"/></svg>',
  shieldOff:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m3 3 18 18"/></svg>',
  triangle:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  lock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  unlock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>',
  chevron:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  loader:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.22-8.56"/></svg>',
  info:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>',
}

const stateCard = document.getElementById('stateCard') as HTMLElement
const stateBody = document.getElementById('stateBody') as HTMLElement
const protectionChip = document.getElementById('protectionChip') as HTMLElement
const protectionText = document.getElementById('protectionText') as HTMLElement
const toggleEl = document.getElementById('toggle') as HTMLButtonElement
const apiEl = document.getElementById('api') as HTMLElement
const queueEl = document.getElementById('queue') as HTMLElement
const lastSyncEl = document.getElementById('lastSync') as HTMLElement
const serviceHint = document.getElementById('serviceHint') as HTMLElement
const syncEl = document.getElementById('sync') as HTMLButtonElement
const refreshEl = document.getElementById('refresh') as HTMLButtonElement
const brandEl = document.getElementById('brand') as HTMLButtonElement
const historyEl = document.getElementById('history') as HTMLButtonElement
const dashboardEl = document.getElementById('dashboard') as HTMLButtonElement
const settingsEl = document.getElementById('settings') as HTMLButtonElement
const sensitivityEl = document.getElementById('sensitivity') as HTMLElement
const sensitivityButtons = Array.from(
  sensitivityEl.querySelectorAll<HTMLButtonElement>('[data-sensitivity]')
)

let currentStatus: StatusSnapshot | null = null
let currentTab: TabStateSnapshot | null = null
let busy = false
let findingsOpen = false
let lastStateKey = ''
let hintTimer: ReturnType<typeof setTimeout> | undefined

function icon(name: IconName): string {
  return ICONS[name]
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      case "'":
        return '&#39;'
      default:
        return character
    }
  })
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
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

const BRAND_NAMES: Record<string, string> = {
  paypal: 'PayPal',
  microsoft: 'Microsoft',
  office365: 'Office 365',
  outlook: 'Outlook',
  apple: 'Apple',
  icloud: 'iCloud',
  amazon: 'Amazon',
  netflix: 'Netflix',
  facebook: 'Facebook',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  google: 'Google',
  gmail: 'Gmail',
  dropbox: 'Dropbox',
  dhl: 'DHL',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  mercadolibre: 'Mercado Libre',
  stripe: 'Stripe',
  coinbase: 'Coinbase',
  binance: 'Binance',
  steam: 'Steam',
  bancolombia: 'Bancolombia',
  bancoestado: 'BancoEstado',
  sii: 'SII',
}

function humanizeBrands(value: string): string {
  return value.replace(
    /\b(office365|mercadolibre|bancolombia|bancoestado|paypal|microsoft|outlook|apple|icloud|amazon|netflix|facebook|instagram|whatsapp|google|gmail|dropbox|linkedin|github|stripe|coinbase|binance|steam|sii|dhl)\b/gi,
    (brand) => BRAND_NAMES[brand.toLowerCase()] ?? brand
  )
}

function humanizeText(value: string): string {
  return humanizeBrands(
    String(value || '')
      .replace(/\bRiesgo none\b/g, 'Sin riesgo')
      .replace(/\bRiesgo low\b/g, 'Riesgo bajo')
      .replace(/\bRiesgo medium\b/g, 'Riesgo medio')
      .replace(/\bRiesgo high\b/g, 'Riesgo alto')
      .replace(/\bRiesgo critical\b/g, 'Riesgo crítico')
      .replace(/\b[A-Za-z]+\b/g, humanizeWord)
  )
}

function humanizeReason(value: string): string {
  return humanizeText(value)
}

function riskText(risk: string): string {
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

function badgeTone(risk: string): 'safe' | 'medium' | 'high' {
  if (risk === 'medium') return 'medium'
  if (risk === 'high' || risk === 'critical') return 'high'
  return 'safe'
}

function scoreTone(risk: string): 'safe' | 'medium' | 'high' {
  if (risk === 'medium') return 'medium'
  if (risk === 'high' || risk === 'critical') return 'high'
  return 'safe'
}

function toneClass(tone: Tone): string {
  if (tone === 'safe') return 'is-safe'
  if (tone === 'medium') return 'is-medium'
  if (tone === 'high') return 'is-high'
  return 'is-off'
}

function blockLabel(value: string): string {
  return (
    {
      none: 'Sin bloqueo activo',
      network: 'Bloqueo de red',
      navigation: 'Navegación redirigida',
      dom: 'Interacción bloqueada',
    }[value] ?? value
  )
}

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

function formatSync(value: number | null): string {
  if (!value) return 'Nunca'
  const date = new Date(value)
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  const time = date.toLocaleTimeString('es', {
    hour: '2-digit',
    minute: '2-digit',
  })
  if (sameDay) return `Hoy, ${time}`
  const day = date.toLocaleDateString('es', {
    day: '2-digit',
    month: '2-digit',
  })
  return `${day}, ${time}`
}

function formatFullDate(value: number | null): string {
  if (!value) return 'Sin sincronizaciones registradas'
  return new Date(value).toLocaleString('es')
}

function setHint(text: string): void {
  serviceHint.textContent = text
  if (hintTimer) clearTimeout(hintTimer)
  if (!text) return
  hintTimer = setTimeout(() => {
    serviceHint.textContent = ''
  }, 5_000)
}

function protocolTag(url: string): string {
  if (!url) return ''
  const secure = isHttps(url)
  return `<span class="protocol-tag ${secure ? 'is-secure' : 'is-insecure'}">${icon(secure ? 'lock' : 'unlock')}<span>${secure ? 'HTTPS' : 'HTTP'}</span></span>`
}

function sitePlate(tab: TabStateSnapshot): string {
  const domain = tab.domain || 'Sin dominio'
  const url = tab.url || 'Sin URL'
  const secure = isHttps(tab.url)
  return `<div class="popup-site">
    <span class="popup-site__icon ${secure ? 'is-secure' : 'is-insecure'}" aria-hidden="true">${icon(secure ? 'lock' : 'unlock')}</span>
    <span class="popup-site__copy">
      <span class="popup-site__label">Dominio evaluado</span>
      <strong class="popup-site__domain" title="${escapeHtml(domain)}">${escapeHtml(domain)}</strong>
      <span class="popup-site__url" title="${escapeHtml(url)}">${escapeHtml(url)}</span>
    </span>
    ${protocolTag(tab.url)}
  </div>`
}

function scoreBlock(tab: TabStateSnapshot): string {
  const tone = scoreTone(tab.riskLevel)
  const max = tab.maxPossibleScore || 0
  const rawPercent = max > 0 ? Math.min(100, (tab.score / max) * 100) : 0
  const percent = tab.score > 0 ? Math.max(rawPercent, 8) : 0
  const width = Number(percent.toFixed(2))
  return `<div class="popup-score">
    <span class="popup-score__label">Riesgo</span>
    <div class="score-meter score-meter--compact">
      <div class="score-meter__track" role="img" aria-label="Puntuación de riesgo ${tab.score} de ${max}">
        <span class="score-meter__fill score-meter__fill--${tone}" style="width: ${width}%"></span>
      </div>
    </div>
    <span class="popup-score__value">${tab.score}<span>/${max}</span></span>
  </div>`
}

function riskBadge(tab: TabStateSnapshot): string {
  return `<span class="risk-badge risk-badge--${badgeTone(tab.riskLevel)} risk-badge--sm">${escapeHtml(riskText(tab.riskLevel))}</span>`
}

function authorizedBadge(tab: TabStateSnapshot): string {
  if (!tab.authorized) return ''
  return '<span class="risk-badge risk-badge--safe risk-badge--sm">Autorización temporal</span>'
}

function noticeHtml(status: StatusSnapshot, tab: TabStateSnapshot): string {
  const notes: Array<{ tone: 'safe' | 'medium'; text: string }> = []
  if (!status.apiOnline) {
    notes.push({
      tone: 'medium',
      text: 'Sin conexión con la API. El motor local y la cola siguen activos; los eventos se sincronizarán al reconectar.',
    })
  }
  if (tab.ok && tab.authorized) {
    notes.push({
      tone: 'safe',
      text: 'Autorización temporal activa para esta navegación.',
    })
  }
  return notes
    .map(
      (note) =>
        `<div class="popup-note ${note.tone === 'medium' ? 'is-medium' : ''}">${icon('info')}<span>${escapeHtml(note.text)}</span></div>`
    )
    .join('')
}

function checksHtml(checks: CheckItem[]): string {
  if (checks.length === 0) return ''
  return `<ul class="popup-status__checks">${checks
    .map((check) => {
      const iconName = check.tone === 'safe' ? 'check' : 'triangle'
      const className =
        check.tone === 'medium'
          ? 'is-medium'
          : check.tone === 'high'
            ? 'is-high'
            : ''
      return `<li class="${className}">${icon(iconName)}<span>${escapeHtml(check.text)}</span></li>`
    })
    .join('')}</ul>`
}

function findingsHtml(tab: TabStateSnapshot): string {
  const indicators = tab.indicatorDetails ?? []
  const critical = tab.criticalConditionDetails ?? []
  const detailed = indicators.length + critical.length
  const total = detailed || tab.indicators + tab.criticalConditions
  if (total === 0) return ''

  const body = detailed
    ? `${critical.length > 0
        ? `<div class="popup-critical">
            <span class="popup-critical__title">${icon('triangle')} Condiciones críticas</span>
            <ul>${critical
              .map(
                (condition) =>
                  `<li>${escapeHtml(humanizeText(condition.name))}: ${escapeHtml(humanizeText(condition.reason))}</li>`
              )
              .join('')}</ul>
          </div>`
        : ''}${
        indicators.length > 0
          ? `<ul class="indicator-list">${indicators
              .map(
                (indicator) =>
                  `<li class="indicator">
                    <span class="indicator__id">${escapeHtml(indicator.code)}</span>
                    <span class="indicator__body">
                      <span class="indicator__name">${escapeHtml(humanizeText(indicator.name))}</span>
                      <span class="indicator__description">${escapeHtml(humanizeText(indicator.reason))}</span>
                    </span>
                    <span class="indicator__points">+${indicator.weight}</span>
                  </li>`
              )
              .join('')}</ul>`
          : ''
      }`
    : `<p class="popup-note">${icon('info')}<span>Recarga la extensión para cargar el detalle de los hallazgos.</span></p>`

  return `<div class="popup-findings">
    <button class="popup-findings__summary" type="button" data-action="toggle-findings" aria-expanded="${findingsOpen}">
      <span>${findingsOpen ? 'Ocultar' : 'Ver'} ${total} ${plural(total, 'hallazgo', 'hallazgos')}</span>
      ${icon('chevron')}
    </button>
    <div class="popup-findings__body" ${findingsOpen ? '' : 'hidden'}>${body}</div>
  </div>`
}

function actionsHtml(model: StateModel, status: StatusSnapshot): string {
  if (model.actions === 'warning' || model.actions === 'blocked') {
    return `<div class="popup-actions">
      <button class="btn btn--secondary btn--sm" type="button" data-action="back">Volver atrás</button>
      <button class="btn btn--primary btn--sm" type="button" data-action="dashboard">Centro de control</button>
    </div>`
  }
  if (model.actions === 'disabled') {
    if (status.localPause && !status.remoteDisabled) {
      return `<div class="popup-actions">
        <button class="btn btn--primary btn--sm" type="button" data-action="enable">Activar protección</button>
        <button class="btn btn--secondary btn--sm" type="button" data-action="dashboard">Centro de control</button>
      </div>`
    }
    return `<div class="popup-actions popup-actions--single">
      <button class="btn btn--secondary btn--sm" type="button" data-action="dashboard">Abrir centro de control</button>
    </div>`
  }
  return ''
}

function buildModel(
  status: StatusSnapshot,
  tab: TabStateSnapshot
): StateModel {
  if (status.localPause || status.remoteDisabled) {
    const remote = status.remoteDisabled
    return {
      kind: 'disabled',
      tone: 'off',
      icon: 'shieldOff',
      kicker: 'Protección desactivada',
      title: remote ? 'Desactivada desde el servidor' : 'Navegas sin análisis',
      copy: remote
        ? 'La configuración remota mantiene la protección apagada. El motor local no aplica decisiones de navegación.'
        : 'La pausa es local y no modifica la configuración del servidor. Las decisiones de navegación no se aplican.',
      showRisk: false,
      showSite: tab.ok,
      showScore: false,
      checks: [
        {
          text: remote
            ? 'La configuración remota mantiene la protección apagada.'
            : 'La pausa es local y no cambia la configuración del servidor.',
          tone: 'medium',
        },
        {
          text: 'Las decisiones de navegación no se están aplicando en este navegador.',
          tone: 'medium',
        },
      ],
      actions: 'disabled',
    }
  }

  if (
    tab.ok &&
    (tab.action === 'block' ||
      tab.riskLevel === 'high' ||
      tab.riskLevel === 'critical')
  ) {
    const secure = isHttps(tab.url)
    return {
      kind: 'blocked',
      tone: 'high',
      icon: 'shieldX',
      kicker: 'Acceso bloqueado',
      title: 'WebGuard bloqueó esta navegación',
      copy:
        humanizeReason(tab.actionReason) ||
        'La evaluación bloqueó esta navegación para proteger tus datos.',
      showRisk: true,
      showSite: true,
      showScore: true,
      checks: [
        {
          text: `${tab.indicators} ${plural(tab.indicators, 'indicador detectado', 'indicadores detectados')} por el motor.`,
          tone: 'high',
        },
        {
          text:
            tab.criticalConditions > 0
              ? `${tab.criticalConditions} ${plural(tab.criticalConditions, 'condición crítica', 'condiciones críticas')}.`
              : 'Sin condiciones críticas.',
          tone: tab.criticalConditions > 0 ? 'high' : 'safe',
        },
        {
          text: `Bloqueo aplicado: ${blockLabel(tab.effectiveBlock)}.`,
          tone: 'high',
        },
        {
          text: secure
            ? 'La conexión usa HTTPS, pero el contenido sigue siendo riesgoso.'
            : 'La conexión no usa HTTPS.',
          tone: secure ? 'safe' : 'medium',
        },
      ],
      actions: 'blocked',
    }
  }

  if (
    tab.ok &&
    (tab.action === 'warn' || tab.riskLevel === 'medium')
  ) {
    const secure = isHttps(tab.url)
    return {
      kind: 'warning',
      tone: 'medium',
      icon: 'triangle',
      kicker: 'Revisa antes de continuar',
      title: 'Este sitio puede poner en riesgo tus datos',
      copy:
        humanizeReason(tab.actionReason) ||
        'Se detectaron señales que requieren tu revisión antes de continuar.',
      showRisk: true,
      showSite: true,
      showScore: true,
      checks: [
        {
          text: `${tab.indicators} ${plural(tab.indicators, 'indicador detectado', 'indicadores detectados')} por el motor.`,
          tone: 'medium',
        },
        {
          text:
            tab.criticalConditions > 0
              ? `${tab.criticalConditions} ${plural(tab.criticalConditions, 'condición crítica', 'condiciones críticas')}.`
              : 'Sin condiciones críticas.',
          tone: tab.criticalConditions > 0 ? 'high' : 'safe',
        },
        {
          text: secure
            ? 'La conexión usa HTTPS.'
            : 'La conexión no usa HTTPS.',
          tone: secure ? 'safe' : 'medium',
        },
      ],
      actions: 'warning',
    }
  }

  if (tab.ok) {
    const secure = isHttps(tab.url)
    return {
      kind: 'safe',
      tone: 'safe',
      icon: 'shieldCheck',
      kicker: 'Análisis completado',
      title: 'Sin señales de riesgo en esta navegación',
      copy:
        'El análisis local no detectó señales de riesgo en esta navegación. Este resultado no garantiza que el sitio sea seguro.',
      showRisk: true,
      showSite: true,
      showScore: true,
      checks: [
        {
          text: secure
            ? 'Conexión cifrada con HTTPS.'
            : 'La conexión no usa HTTPS.',
          tone: secure ? 'safe' : 'medium',
        },
        {
          text:
            tab.indicators === 0
              ? 'Sin indicadores detectados.'
              : `${tab.indicators} ${plural(tab.indicators, 'indicador detectado', 'indicadores detectados')}, sin riesgo suficiente para advertir.`,
          tone: tab.indicators === 0 ? 'safe' : 'medium',
        },
        {
          text:
            tab.criticalConditions === 0
              ? 'Sin condiciones críticas.'
              : `${tab.criticalConditions} ${plural(tab.criticalConditions, 'condición crítica', 'condiciones críticas')}.`,
          tone: tab.criticalConditions === 0 ? 'safe' : 'high',
        },
      ],
      actions: 'none',
    }
  }

  return {
    kind: 'idle',
    tone: 'safe',
    icon: 'shieldCheck',
    kicker: 'Protección activa',
    title: 'Listo para proteger tu navegación',
    copy:
      'Abre una pestaña para analizar su navegación. WebGuard usa el estado real de la extensión.',
    showRisk: false,
    showSite: false,
    showScore: false,
    checks: [
      {
        text: 'La protección local está activa.',
        tone: 'safe',
      },
      {
        text: 'El motor y la cola funcionan en segundo plano.',
        tone: 'safe',
      },
    ],
    actions: 'none',
  }
}

function renderLoading(): void {
  stateCard.dataset.state = 'loading'
  stateCard.setAttribute('aria-busy', 'true')
  stateBody.innerHTML = `<div class="popup-scanning">
    <div class="popup-scanning__head">
      <span class="popup-spinner" aria-hidden="true">${icon('loader')}</span>
      <div class="popup-status__copy-block">
        <p class="popup-status__kicker">Análisis en curso</p>
        <h2 class="popup-status__title">Revisando este sitio</h2>
        <p class="popup-status__copy">Consultando la pestaña activa y el estado real de la protección.</p>
      </div>
    </div>
    <div class="popup-scanning__track" aria-hidden="true"><span></span></div>
    <ul class="popup-scanning__steps">
      <li>Leyendo la URL y el contexto de navegación</li>
      <li>Evaluando indicadores con el motor local</li>
      <li>Aplicando la decisión de protección</li>
    </ul>
  </div>`
}

function renderError(): void {
  stateCard.dataset.state = 'offline'
  stateCard.setAttribute('aria-busy', 'false')
  stateBody.innerHTML = `<div class="popup-error">
    <strong>No se pudo consultar la extensión</strong>
    <span>Recarga WebGuard o abre una pestaña nueva para volver a intentarlo.</span>
    <div class="popup-actions popup-actions--single">
      <button class="btn btn--secondary btn--sm" type="button" data-action="retry">Reintentar</button>
    </div>
  </div>`
  setHint('Sin conexión con la extensión.')
}

function renderState(status: StatusSnapshot, tab: TabStateSnapshot): void {
  const model = buildModel(status, tab)
  const meta = model.showRisk
    ? `<div class="popup-status__meta">${riskBadge(tab)}${authorizedBadge(tab)}</div>`
    : ''
  stateCard.dataset.state = model.kind
  stateCard.setAttribute('aria-busy', 'false')
  stateBody.innerHTML = `<div class="popup-status">
    <div class="popup-status__head">
      <span class="popup-status__icon ${toneClass(model.tone)}" aria-hidden="true">${icon(model.icon)}</span>
      <div class="popup-status__copy-block">
        <p class="popup-status__kicker">${escapeHtml(model.kicker)}</p>
        <h2 class="popup-status__title">${escapeHtml(model.title)}</h2>
        <p class="popup-status__copy">${escapeHtml(model.copy)}</p>
      </div>
    </div>
    ${meta}
    ${model.showSite ? sitePlate(tab) : ''}
    ${model.showScore ? scoreBlock(tab) : ''}
    ${checksHtml(model.checks)}
    ${noticeHtml(status, tab)}
    ${findingsHtml(tab)}
    ${actionsHtml(model, status)}
  </div>`
}

function renderCurrentState(): void {
  if (!currentStatus || !currentTab) return
  renderState(currentStatus, currentTab)
}

function renderService(status: StatusSnapshot): void {
  apiEl.textContent = status.apiOnline ? 'Conectada' : 'Sin conexión'
  apiEl.classList.toggle('is-off', !status.apiOnline)
  queueEl.textContent =
    status.queueSize === 0
      ? 'Al día'
      : `${status.queueSize} ${plural(status.queueSize, 'pendiente', 'pendientes')}`
  queueEl.title =
    status.queueSize === 0
      ? 'Sin eventos pendientes de sincronización'
      : `${status.queueSize} ${plural(status.queueSize, 'evento pendiente', 'eventos pendientes')}`
  queueEl.classList.toggle('is-off', status.queueSize > 0)
  lastSyncEl.textContent = formatSync(status.lastSyncAt)
  lastSyncEl.title = formatFullDate(status.lastSyncAt)
  for (const button of sensitivityButtons) {
    const active = button.dataset.sensitivity === status.sensitivity
    button.classList.toggle('is-active', active)
    button.setAttribute('aria-pressed', String(active))
  }
}

function updateControls(): void {
  const status = currentStatus
  const remote = status?.remoteDisabled ?? false
  const paused = status?.localPause ?? false
  const checked = status ? !paused : true
  toggleEl.disabled = busy || remote
  toggleEl.classList.toggle('is-checked', checked)
  toggleEl.setAttribute('aria-checked', String(checked))
  protectionText.textContent = remote
    ? 'Desactivada'
    : paused
      ? 'Pausada'
      : 'Activa'
  protectionChip.classList.toggle('is-off', remote || paused)
  const dot = protectionChip.querySelector('.status-dot')
  if (dot) dot.classList.toggle('is-off', remote || paused)
  syncEl.disabled = busy
  refreshEl.disabled = busy
  brandEl.disabled = busy
  historyEl.disabled = busy
  dashboardEl.disabled = busy
  settingsEl.disabled = busy
  for (const button of sensitivityButtons) button.disabled = busy
}

function setBusy(next: boolean): void {
  busy = next
  updateControls()
}

function stateKey(status: StatusSnapshot, tab: TabStateSnapshot): string {
  return [
    status.localPause,
    status.remoteDisabled,
    tab.ok,
    tab.url,
    tab.action,
    tab.riskLevel,
    tab.score,
  ].join(':')
}

function render(status: StatusSnapshot, tab: TabStateSnapshot): void {
  const nextKey = stateKey(status, tab)
  if (nextKey !== lastStateKey) {
    lastStateKey = nextKey
    findingsOpen = false
  }
  currentStatus = status
  currentTab = tab
  renderState(status, tab)
  renderService(status)
  updateControls()
}

async function sendMessage<T>(message: unknown): Promise<T> {
  return (await browser.runtime.sendMessage(message)) as T
}

async function getStatus(): Promise<StatusSnapshot> {
  return sendMessage<StatusSnapshot>({ type: 'GET_STATUS' })
}

async function getTabState(): Promise<TabStateSnapshot> {
  return sendMessage<TabStateSnapshot>({ type: 'GET_TAB_STATE' })
}

async function refresh(manual = false): Promise<boolean> {
  if (manual) setBusy(true)
  try {
    const [status, tab] = await Promise.all([getStatus(), getTabState()])
    render(status, tab)
    return true
  } catch {
    renderError()
    return false
  } finally {
    if (manual) setBusy(false)
  }
}

function joinUrl(base: string, path: string): string {
  try {
    return new URL(path.startsWith('/') ? path : `/${path}`, base).toString()
  } catch {
    return base
  }
}

async function openDashboard(path = ''): Promise<void> {
  setBusy(true)
  try {
    const status = currentStatus ?? (await getStatus())
    const url = path ? joinUrl(status.dashboardUrl, path) : status.dashboardUrl
    await browser.tabs.create({ url })
    window.close()
  } catch {
    setHint('No se pudo abrir el centro de control.')
  } finally {
    setBusy(false)
  }
}

async function goBack(): Promise<void> {
  try {
    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    })
    if (tab?.id == null) {
      setHint('No hay una pestaña activa para volver atrás.')
      return
    }
    await browser.tabs.goBack(tab.id)
    window.close()
  } catch {
    setHint('No se pudo volver atrás.')
  }
}

async function setProtection(enabled: boolean): Promise<void> {
  setBusy(true)
  setHint(enabled ? 'Activando protección...' : 'Pausando protección local...')
  try {
    await sendMessage({ type: 'SET_PROTECTION', enabled })
    const ok = await refresh(false)
    if (ok) {
      setHint(
        enabled
          ? 'Protección activa.'
          : 'Protección pausada en este navegador.'
      )
    }
  } catch {
    setHint('No se pudo cambiar la protección.')
  } finally {
    setBusy(false)
  }
}

async function setSensitivity(sensitivity: string): Promise<void> {
  setBusy(true)
  setHint('Guardando sensibilidad...')
  try {
    const result = await sendMessage<{ online?: boolean }>({
      type: 'SET_SENSITIVITY',
      sensitivity,
    })
    setHint(
      result.online
        ? 'Sensibilidad actualizada en el servidor.'
        : 'API no disponible: sensibilidad aplicada solo en local.'
    )
    await refresh(false)
  } catch {
    setHint('No se pudo actualizar la sensibilidad.')
  } finally {
    setBusy(false)
  }
}

async function syncNow(): Promise<void> {
  setBusy(true)
  setHint('Sincronizando eventos...')
  try {
    const result = await sendMessage<{
      sent: number
      rejected: number
      skipped: boolean
    }>({ type: 'SYNC_NOW' })
    if (result.skipped) {
      setHint('Ya hay una sincronización en curso.')
    } else if (result.sent === 0 && result.rejected === 0) {
      setHint('No hay eventos pendientes.')
    } else {
      setHint(`Enviados: ${result.sent}. Rechazados: ${result.rejected}.`)
    }
    await refresh(false)
  } catch {
    setHint('No se pudo sincronizar.')
  } finally {
    setBusy(false)
  }
}

async function refreshConfig(): Promise<void> {
  setBusy(true)
  setHint('Actualizando configuración...')
  try {
    const result = await sendMessage<{ ok: boolean }>({
      type: 'REFRESH_CONFIG',
    })
    setHint(
      result.ok
        ? 'Configuración actualizada.'
        : 'No se pudo actualizar la configuración.'
    )
    await refresh(false)
  } catch {
    setHint('No se pudo actualizar la configuración.')
  } finally {
    setBusy(false)
  }
}

toggleEl.addEventListener('click', () => {
  const enabled = toggleEl.getAttribute('aria-checked') !== 'true'
  void setProtection(enabled)
})

for (const button of sensitivityButtons) {
  button.addEventListener('click', () => {
    const value = button.dataset.sensitivity
    if (!value || value === currentStatus?.sensitivity) return
    void setSensitivity(value)
  })
}

syncEl.addEventListener('click', () => {
  void syncNow()
})

refreshEl.addEventListener('click', () => {
  void refreshConfig()
})

brandEl.addEventListener('click', () => {
  void openDashboard()
})

dashboardEl.addEventListener('click', () => {
  void openDashboard()
})

historyEl.addEventListener('click', () => {
  void openDashboard('/events')
})

settingsEl.addEventListener('click', () => {
  void browser.runtime.openOptionsPage()
})

stateBody.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const actionEl = target.closest<HTMLElement>('[data-action]')
  if (!actionEl) return
  const action = actionEl.dataset.action
  if (action === 'toggle-findings') {
    findingsOpen = !findingsOpen
    renderCurrentState()
    return
  }
  if (action === 'back') {
    void goBack()
    return
  }
  if (action === 'dashboard') {
    void openDashboard()
    return
  }
  if (action === 'enable') {
    void setProtection(true)
    return
  }
  if (action === 'retry') {
    void refresh(true)
  }
})

renderLoading()
void refresh()
setInterval(() => {
  if (!busy) void refresh()
}, 3_000)
