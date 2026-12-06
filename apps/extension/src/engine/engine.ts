import { evaluateCriticalConditions } from './critical'
import { evaluateFormIndicator, evaluateUrlIndicators } from './indicators'
import { INITIAL_RULE_WEIGHTS, RISKY_TLDS } from './lexicons'
import { buildReducedUrl, findListMatch, parseUrlContext, sanitizePath } from './normalize'
import type {
  CriticalCode,
  DetectionInput,
  DetectionResult,
  DetectedIndicator,
  EngineConfig,
  IndicatorCode,
  ProtectionAction,
  RawIndicator,
  RiskLevel,
  RuleSetting,
  Sensitivity,
} from './types'

const INDICATOR_NAMES: Record<IndicatorCode, string> = {
  IND01: 'Longitud anomala de URL',
  IND02: 'Exceso de subdominios',
  IND03: 'Caracteres especiales inusuales',
  IND04: 'Direccion IP en lugar de dominio',
  IND05: 'Ausencia de HTTPS',
  IND06: 'TLD de riesgo',
  IND07: 'Palabras de suplantacion',
  IND08: 'Unicode sospechoso',
  IND09: 'Formulario no confiable',
}

const ORDER: IndicatorCode[] = [
  'IND01',
  'IND02',
  'IND03',
  'IND04',
  'IND05',
  'IND06',
  'IND07',
  'IND08',
  'IND09',
]

export class EngineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EngineError'
  }
}

export function createDefaultRules(): RuleSetting[] {
  return ORDER.map((code) => ({
    code,
    weight: INITIAL_RULE_WEIGHTS[code] ?? 1,
    enabled: true,
  }))
}

export function defaultEngineConfig(): EngineConfig {
  return {
    protectionEnabled: true,
    sensitivity: 'balanced',
    rules: createDefaultRules(),
    allowlist: [],
    blocklist: [],
    tldCatalog: [...RISKY_TLDS],
    configVersion: 1,
  }
}

export function evaluate(
  input: DetectionInput,
  config: EngineConfig = defaultEngineConfig()
): DetectionResult {
  const context = parseUrlContext(input.url)
  if (!context) {
    throw new EngineError('URL no analizable')
  }
  const analyzedAt = input.now ?? new Date().toISOString()
  const stage = input.stage ?? 'url'
  // La protección desactivada devuelve una evaluación neutra; así la UI
  // puede seguir mostrando estado sin ejecutar reglas.
  if (!config.protectionEnabled) {
    return {
      domain: context.hostnameAscii,
      reducedUrl: buildReducedUrl(context),
      path: sanitizePath(context.pathname),
      score: 0,
      maxPossibleScore: 0,
      sensitivity: config.sensitivity,
      riskLevel: 'none',
      action: 'allow',
      indicators: [],
      criticalConditions: [],
      listMatch: 'none',
      stage,
      analyzedAt,
      configVersion: config.configVersion,
      actionReason: 'Proteccion desactivada',
    }
  }
  // Solo las reglas habilitadas suman al máximo posible; esto mantiene
  // coherente el porcentaje mostrado aunque se desactive un indicador.
  const ruleMap = new Map(config.rules.map((rule) => [rule.code, rule]))
  const enabledWeights: Record<string, number> = {}
  let maxPossibleScore = 0
  for (const code of ORDER) {
    const rule = ruleMap.get(code)
    if (!rule?.enabled) continue
    enabledWeights[code] = rule.weight
    maxPossibleScore += rule.weight
  }
  const preliminary = evaluateUrlIndicators(
    context,
    { tldCatalog: config.tldCatalog },
    enabledWeights,
    config.sensitivity
  )
  const formEvaluation = evaluateFormIndicator(
    context,
    input.forms ?? [],
    { tldCatalog: config.tldCatalog },
    enabledWeights,
    config.sensitivity,
    preliminary
  )
  const raw: Record<IndicatorCode, RawIndicator> = {
    ...(preliminary.raw as Record<IndicatorCode, RawIndicator>),
    IND09: formEvaluation.raw,
  }
  const indicators: DetectedIndicator[] = []
  for (const code of ORDER) {
    const item = raw[code]
    const rule = ruleMap.get(code)
    if (!item?.active || !rule?.enabled) continue
    indicators.push({
      code,
      name: INDICATOR_NAMES[code],
      weight: rule.weight,
      reason: item.reason,
    })
  }
  const score = indicators.reduce((total, item) => total + item.weight, 0)
  const criticalConditions = evaluateCriticalConditions(
    context,
    raw,
    formEvaluation.credentialHttp
  )
  const listMatch = findListMatch(context.hostnameAscii, [
    ...config.blocklist,
    ...config.allowlist,
  ])
  const ordinaryRisk = score === 0 ? 'none' : band(score, config.sensitivity)
  const riskLevel: RiskLevel =
    criticalConditions.length > 0 ? 'critical' : ordinaryRisk
  // Precedencia: bloqueo explícito, condición crítica, excepción y, por
  // último, el nivel de riesgo calculado por puntuación.
  let action: ProtectionAction
  let actionReason: string
  if (listMatch === 'blocklist') {
    action = 'block'
    actionReason = 'Coincidencia con la lista de bloqueos'
  } else if (criticalConditions.length > 0) {
    action = 'block'
    actionReason = `Condicion critica: ${criticalConditions.join(', ')}`
  } else if (listMatch === 'allowlist') {
    action = 'allow'
    actionReason = 'Excepcion de la lista de permitidos'
  } else {
    action = actionForRisk(riskLevel)
    actionReason = reasonForAction(action, riskLevel)
  }
  const reducedUrl = buildReducedUrl(context)
  return {
    domain: context.hostnameAscii,
    reducedUrl,
    path: sanitizePath(context.pathname),
    score,
    maxPossibleScore,
    sensitivity: config.sensitivity,
    riskLevel,
    action,
    indicators,
    criticalConditions: criticalConditions as CriticalCode[],
    listMatch,
    stage,
    analyzedAt,
    configVersion: config.configVersion,
    actionReason,
  }
}

export function band(score: number, sensitivity: Sensitivity): RiskLevel {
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

function actionForRisk(risk: RiskLevel): ProtectionAction {
  if (risk === 'high' || risk === 'critical') return 'block'
  if (risk === 'medium') return 'warn'
  return 'allow'
}

function reasonForAction(action: ProtectionAction, risk: RiskLevel): string {
  if (action === 'block') return `Riesgo ${risk}: bloqueo`
  if (action === 'warn') return `Riesgo ${risk}: advertencia`
  return `Riesgo ${risk}: permitido`
}
