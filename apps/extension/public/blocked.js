;(function () {
  const params = new URLSearchParams(location.search)
  const reason = params.get('reason')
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
  const copyButton = document.getElementById('wg-copy')
  const copyStatus = document.getElementById('wg-copy-status')
  const report = document.getElementById('wg-report')
  const dashboard = document.getElementById('wg-dashboard')
  const dashboardOutcome = document.getElementById('wg-dashboard-outcome')

  let dashboardUrl = ''
  let reportText = ''
  let currentData = null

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

    const reasonEl = document.createElement('span')
    reasonEl.className = 'indicator__description'
    reasonEl.textContent = humanizeText(item.reason)

    body.append(name, reasonEl)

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
    applyBadge(riskEl, res.riskLevel || 'high')
    applyBadge(bannerRisk, res.riskLevel || 'high')
    riskLabelEl.textContent = 'Nivel calculado por el motor local'
    scoreNote.textContent =
      max > 0
        ? 'La puntuación se calcula con los indicadores detectados. El máximo posible es ' +
          max +
          '.'
        : 'El bloqueo se aplicó antes de completar la navegación.'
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
    kicker.textContent = 'Navegación bloqueada'
    detail.textContent = naturalReason(
      res.actionReason,
      'La evaluación bloqueó esta navegación para proteger tus datos'
    )
    recommendation.textContent = critical.length
      ? 'No continúes hacia este sitio. La navegación tiene condiciones críticas.'
      : 'No continúes hacia este sitio. Si necesitas acceder, revisa el dominio y consulta con el responsable del entorno.'
    outcomeCopy.textContent =
      'La pantalla de bloqueo no ofrece continuar hacia el contenido. Puedes volver atrás o revisar el evento en el centro de control.'
  }

  function formatReportDate(value) {
    if (!value) return 'No disponible'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return String(value)
    return date.toLocaleString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function blockType(value) {
    return (
      {
        block: 'Bloqueo de navegación',
        warn: 'Advertencia aceptada por el usuario',
      }[value] || 'Bloqueo de seguridad'
    )
  }

  function buildReport() {
    if (!currentData) return ''
    const data = currentData
    const reason = naturalReason(
      data.actionReason,
      'La evaluación bloqueó esta navegación para proteger tus datos'
    )
    const lines = [
      'WebGuard - Informe de bloqueo',
      'Evento: ' + (data.eventId || 'No disponible'),
      'Fecha y hora: ' + formatReportDate(data.occurredAt),
      'Dominio: ' + (data.host || 'desconocido'),
      'URL analizada: ' + (displayUrl(data) || 'No disponible'),
      'Puntuación de riesgo: ' +
        (Number(data.score) || 0) +
        '/' +
        (Number(data.maxPossibleScore) || 0),
      'Nivel de riesgo: ' + riskLabel(data.riskLevel || 'high'),
      'Tipo de bloqueo: ' + blockType(data.decision),
      '',
      'Motivo principal: ' + reason,
      '',
      'Indicadores detectados:',
    ]
    if (!data.indicators || data.indicators.length === 0) {
      lines.push('- Sin indicadores registrados')
    } else {
      for (const item of data.indicators) {
        lines.push(
          '- ' +
            item.code +
            ' · ' +
            humanizeText(item.name) +
            ': ' +
            humanizeText(item.reason) +
            ' (peso ' +
            item.weight +
            ')'
        )
      }
    }
    lines.push('', 'Condiciones críticas:')
    if (!data.criticalConditions || data.criticalConditions.length === 0) {
      lines.push('- Sin condiciones críticas registradas')
    } else {
      for (const item of data.criticalConditions) {
        const normalized = normalizeCritical(item)
        lines.push(
          '- ' +
            normalized.code +
            ' · ' +
            humanizeText(normalized.name) +
            ': ' +
            humanizeText(normalized.reason)
        )
      }
    }
    lines.push(
      '',
      'Este informe se generó automáticamente a partir del evento registrado por WebGuard.',
      'El bloqueo no se relaja desde esta pantalla.'
    )
    return lines.join('\n')
  }

  function updateReport() {
    reportText = buildReport()
  }

  function openDashboard() {
    if (!dashboardUrl) return
    chrome.tabs.create({ url: dashboardUrl })
  }

  function fallbackCopy() {
    report.value = reportText
    report.hidden = false
    report.focus()
    report.select()
    copyStatus.textContent =
      'No se pudo copiar automáticamente. El informe está seleccionado para que lo copies.'
  }

  function copyReport() {
    updateReport()
    if (!reportText) {
      copyStatus.textContent = 'El informe todavía no está disponible.'
      return
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      fallbackCopy()
      return
    }
    navigator.clipboard.writeText(reportText).then(
      function () {
        copyStatus.textContent = 'Informe copiado al portapapeles.'
      },
      function () {
        fallbackCopy()
      }
    )
  }

  function loadDashboardUrl() {
    chrome.runtime.sendMessage({ type: 'GET_STATUS' }, function (status) {
      if (status && status.dashboardUrl) {
        dashboardUrl = status.dashboardUrl
      }
    })
  }

  back.addEventListener('click', function () {
    history.back()
  })

  dashboard.addEventListener('click', openDashboard)
  dashboardOutcome.addEventListener('click', openDashboard)
  copyButton.addEventListener('click', copyReport)

  loadDashboardUrl()

  if (reason === 'dnr') {
    currentData = {
      host: 'Regla de bloqueo de red',
      url: '',
      eventId: 'Regla DNR',
      occurredAt: new Date().toISOString(),
      decision: 'block',
      score: 0,
      maxPossibleScore: 0,
      riskLevel: 'high',
      actionReason:
        'El destino coincide con una regla de bloqueo de red (declarativeNetRequest), por lo que la solicitud no se completó.',
      indicators: [],
      criticalConditions: [],
    }
    kicker.textContent = 'Sitio bloqueado por regla de red'
    detail.textContent = currentData.actionReason
    host.textContent = currentData.host
    urlEl.textContent = 'Solicitud no completada'
    protocol.hidden = true
    meta.textContent = 'Origen del bloqueo: regla DNR'
    applyBadge(riskEl, 'high')
    applyBadge(bannerRisk, 'high')
    scoreEl.textContent = '0'
    maxEl.textContent = '0'
    gauge.style.width = '100%'
    scoreNote.textContent = 'El bloqueo se aplicó antes de completar la navegación.'
    renderReasons([], [])
    renderIndicators([], [])
    reasonsEl.replaceChildren()
    const row = document.createElement('li')
    const number = document.createElement('span')
    number.className = 'reason-list__index'
    number.textContent = '01'
    const copy = document.createElement('span')
    copy.textContent = currentData.actionReason
    row.append(number, copy)
    reasonsEl.append(row)
    reasonCount.textContent = '1 motivo'
    recommendation.textContent =
      'No continúes hacia este sitio. Si necesitas acceder, revisa el dominio y consulta con el responsable del entorno.'
    outcomeCopy.textContent =
      'La pantalla de bloqueo no ofrece continuar hacia el contenido. Puedes volver atrás o revisar el evento en el centro de control.'
    updateReport()
    return
  }

  if (!navigationId) {
    detail.textContent =
      'No se recibió un identificador de navegación válido. La protección no se relaja por este fallo.'
    outcomeCopy.textContent =
      'No se pudo recuperar el contexto de este bloqueo. Vuelve atrás y accede de nuevo desde el origen.'
    return
  }

  chrome.runtime.sendMessage(
    { type: 'GET_NAV', navigationId: navigationId },
    function (res) {
      if (!res || !res.ok) {
        detail.textContent =
          'El contexto de la navegación expiró o ya no está disponible. La protección no se relaja por este fallo.'
        outcomeCopy.textContent =
          'No se pudo recuperar el contexto de este bloqueo. Vuelve atrás y accede de nuevo desde el origen.'
        return
      }

      currentData = res
      if (res.dashboardUrl) dashboardUrl = res.dashboardUrl

      renderSite(res)
      renderScore(res)
      renderCopy(res, res.criticalConditions || [])
      renderReasons(res.indicators || [], res.criticalConditions || [])
      renderIndicators(res.indicators || [], res.criticalConditions || [])
      updateReport()
    }
  )
})()
