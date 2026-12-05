;(function () {
  const params = new URLSearchParams(location.search)
  const navigationId = params.get('navigationId')
  const detail = document.getElementById('wg-detail')
  const meta = document.getElementById('wg-meta')
  const kicker = document.getElementById('wg-kicker')
  const host = document.getElementById('wg-host')
  const urlEl = document.getElementById('wg-url')
  const protocol = document.getElementById('wg-protocol')
  const scoreEl = document.getElementById('wg-score')
  const maxEl = document.getElementById('wg-max')
  const gauge = document.getElementById('wg-gauge')
  const riskEl = document.getElementById('wg-risk')
  const bannerRisk = document.getElementById('wg-banner-risk')
  const riskLabelEl = document.getElementById('wg-risk-label')
  const scoreNote = document.getElementById('wg-score-note')
  const reasonsEl = document.getElementById('wg-reasons')
  const reasonCount = document.getElementById('wg-reason-count')
  const indicatorsEl = document.getElementById('wg-indicators')
  const indicatorCount = document.getElementById('wg-indicator-count')
  const criticalEl = document.getElementById('wg-critical')
  const recommendation = document.getElementById('wg-recommendation')
  const outcomeCopy = document.getElementById('wg-outcome-copy')
  const back = document.getElementById('wg-back')
  const next = document.getElementById('wg-continue')
  const dashboard = document.getElementById('wg-dashboard')

  let dashboardUrl = ''

  function riskLabel(risk) {
    return (
      {
        none: 'Sin riesgo',
        low: 'Riesgo bajo',
        medium: 'Riesgo medio',
        high: 'Riesgo alto',
        critical: 'Riesgo crítico',
      }[risk] || risk
    )
  }

  function badgeTone(risk) {
    if (risk === 'medium') return 'medium'
    if (risk === 'high' || risk === 'critical') return 'high'
    return 'safe'
  }

  function applyBadge(element, risk) {
    if (!element) return
    element.className = 'risk-badge risk-badge--' + badgeTone(risk)
    element.textContent = riskLabel(risk)
  }

  function plural(count, one, many) {
    return count === 1 ? one : many
  }

  const ACCENT_FIXES = {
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

  function humanizeWord(word) {
    const fixed = ACCENT_FIXES[word.toLowerCase()]
    if (!fixed) return word
    return word.charAt(0) === word.charAt(0).toUpperCase()
      ? fixed.charAt(0).toUpperCase() + fixed.slice(1)
      : fixed
  }

  const BRAND_NAMES = {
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

  function humanizeBrands(value) {
    return value.replace(
      /\b(office365|mercadolibre|bancolombia|bancoestado|paypal|microsoft|outlook|apple|icloud|amazon|netflix|facebook|instagram|whatsapp|google|gmail|dropbox|linkedin|github|stripe|coinbase|binance|steam|sii|dhl)\b/gi,
      function (brand) {
        return BRAND_NAMES[brand.toLowerCase()] || brand
      }
    )
  }

  function humanizeText(value) {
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

  function humanizeReason(value) {
    return humanizeText(value)
  }

  function naturalReason(value, fallback) {
    const text = humanizeReason(value) || fallback
    return /[.!?]$/.test(text) ? text : text + '.'
  }

  function normalizeCritical(item) {
    if (typeof item === 'string') {
      return {
        code: item,
        name: 'Condición crítica',
        reason: 'El motor marcó esta condición como crítica.',
      }
    }
    return item || {}
  }

  function isHttps(url) {
    try {
      return new URL(url).protocol === 'https:'
    } catch {
      return false
    }
  }
  const PROTOCOL_ICONS = {
    secure:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    insecure:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
  }

  function sanitizeUrl(value) {
    if (!value) return ''
    try {
      const parsed = new URL(value)
      parsed.search = ''
      parsed.hash = ''
      return parsed.toString()
    } catch {
      return String(value).split('?')[0].split('#')[0]
    }
  }

  function displayUrl(data) {
    return data.reducedUrl || sanitizeUrl(data.url || '')
  }

  function applyProtocol(element, rawUrl) {
    const secure = isHttps(rawUrl || '')
    element.innerHTML =
      (secure ? PROTOCOL_ICONS.secure : PROTOCOL_ICONS.insecure) +
      '<span>' +
      (secure ? 'HTTPS' : 'HTTP') +
      '</span>'
    element.className =
      'protocol-tag ' + (secure ? 'is-secure' : 'is-insecure')
    element.title = secure
      ? 'La conexión usa HTTPS'
      : 'La conexión no usa HTTPS'
    element.hidden = false
  }

  function createIndicator(item) {
    const row = document.createElement('li')
    row.className = 'indicator'

    const id = document.createElement('span')
    id.className = 'indicator__id'
    id.textContent = item.code

    const body = document.createElement('span')
    body.className = 'indicator__body'

    const name = document.createElement('span')
    name.className = 'indicator__name'
    name.textContent = humanizeText(item.name)

    const reason = document.createElement('span')
    reason.className = 'indicator__description'
    reason.textContent = humanizeText(item.reason)

    body.append(name, reason)

    const points = document.createElement('span')
    points.className = 'indicator__points'
    points.textContent = '+' + item.weight

    row.append(id, body, points)
    return row
  }

  function renderReasons(indicators, critical) {
    const items = []
    for (const item of indicators) items.push(humanizeText(item.name) + ': ' + humanizeText(item.reason))
    for (const item of critical) {
      const normalized = normalizeCritical(item)
      items.push(humanizeText(normalized.name) + ': ' + humanizeText(normalized.reason))
    }

    reasonsEl.replaceChildren(
      ...items.map(function (text, index) {
        const row = document.createElement('li')
        const number = document.createElement('span')
        number.className = 'reason-list__index'
        number.textContent = String(index + 1).padStart(2, '0')
        const copy = document.createElement('span')
        copy.textContent = text
        row.append(number, copy)
        return row
      })
    )
    reasonCount.textContent = items.length
      ? items.length + ' ' + plural(items.length, 'motivo', 'motivos')
      : ''
  }

  function renderIndicators(indicators, critical) {
    indicatorsEl.replaceChildren(...indicators.map(createIndicator))
    indicatorCount.textContent = indicators.length
      ? indicators.length +
        ' ' +
        plural(indicators.length, 'indicador', 'indicadores')
      : ''

    if (!critical.length) {
      criticalEl.hidden = true
      criticalEl.replaceChildren()
      return
    }

    const title = document.createElement('span')
    title.className = 'security-critical__title'
    title.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>'
    title.append(document.createTextNode('Condiciones críticas'))

    const list = document.createElement('ul')
    for (const item of critical) {
      const normalized = normalizeCritical(item)
      const row = document.createElement('li')
      row.textContent =
        humanizeText(normalized.name) + ': ' + humanizeText(normalized.reason)
      list.append(row)
    }

    criticalEl.replaceChildren(title, list)
    criticalEl.hidden = false
  }

  function renderScore(res) {
    const max = Number(res.maxPossibleScore) || 0
    const score = Number(res.score) || 0
    const percent = max > 0 ? Math.min(100, Math.round((score / max) * 100)) : 0
    scoreEl.textContent = String(score)
    maxEl.textContent = String(max)
    gauge.style.width = percent + '%'
    applyBadge(riskEl, res.riskLevel)
    applyBadge(bannerRisk, res.riskLevel)
    riskLabelEl.textContent = 'Nivel calculado por el motor local'
    scoreNote.textContent =
      max > 0
        ? 'La puntuación se calcula con los indicadores detectados. El máximo posible es ' +
          max +
          '.'
        : 'La puntuación se calcula con los indicadores detectados en esta navegación.'
  }

  function renderSite(res) {
    const shownUrl = displayUrl(res)
    host.textContent = res.host || 'Sin dominio'
    host.title = res.host || 'Sin dominio'
    urlEl.textContent = shownUrl
    urlEl.title = shownUrl
    if (shownUrl) {
      applyProtocol(protocol, res.url || shownUrl)
    } else {
      protocol.hidden = true
    }
    meta.textContent = 'Host evaluado: ' + (res.host || 'desconocido')
  }

  function renderCopy(res, critical) {
    const label = riskLabel(res.riskLevel).toLowerCase().replace(/^riesgo /, '')
    kicker.textContent = 'Riesgo ' + label + ' detectado'
    detail.textContent = naturalReason(
      res.actionReason,
      'Se detectaron señales que requieren tu revisión antes de continuar'
    )
    recommendation.textContent = critical.length
      ? 'No introduzcas credenciales ni datos personales. Esta navegación tiene condiciones críticas.'
      : 'No introduzcas credenciales ni datos personales hasta verificar el destino.'
    outcomeCopy.textContent =
      'La autorización es temporal y solo se aplica a esta navegación. Si el contexto cambia, WebGuard volverá a evaluar el sitio.'
  }

  function disable(message) {
    next.disabled = true
    next.textContent = 'Continuar no disponible'
    if (message) detail.textContent = message
    outcomeCopy.textContent =
      'No se pudo recuperar el contexto de esta advertencia. Vuelve atrás y accede de nuevo desde el origen.'
  }

  back.addEventListener('click', function () {
    history.back()
  })

  dashboard.addEventListener('click', function () {
    if (!dashboardUrl) return
    chrome.tabs.create({ url: dashboardUrl })
  })

  if (!navigationId) {
    disable('No se recibió un identificador de navegación válido.')
    return
  }

  chrome.runtime.sendMessage(
    { type: 'GET_NAV', navigationId: navigationId },
    function (res) {
      if (!res || !res.ok) {
        disable(
          'El contexto de la navegación expiró o ya no está disponible. Vuelve a intentarlo desde el origen.'
        )
        return
      }

      const indicators = res.indicators || []
      const critical = res.criticalConditions || []
      dashboardUrl = res.dashboardUrl || ''

      renderSite(res)
      renderScore(res)
      renderCopy(res, critical)
      renderReasons(indicators, critical)
      renderIndicators(indicators, critical)

      next.addEventListener('click', function () {
        next.disabled = true
        next.textContent = 'Registrando autorización...'
        chrome.runtime.sendMessage(
          { type: 'CONTINUE_NAV', navigationId: navigationId },
          function (result) {
            if (!result || !result.ok) {
              next.textContent = 'Continuar no disponible'
              detail.textContent =
                'No se pudo registrar la autorización temporal. Inténtalo de nuevo.'
              return
            }
            next.textContent = 'Autorización registrada'
          }
        )
      })
    }
  )
})()
