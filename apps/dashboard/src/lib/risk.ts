import type {
  AnalysisResult,
  ProtectionAction,
  RiskLevel,
  Rule,
  RuleCategory,
  Sensitivity,
  UserDecision,
} from '../types'

export const MAX_SCORE = 16

export interface RiskBands {
  medium: number
  high: number
}

// Los umbrales deben coincidir con los del motor para que el dashboard
// clasifique los eventos con el mismo criterio que la extensión.
export const RISK_BANDS: Record<Sensitivity, RiskBands> = {
  low: { medium: 5, high: 9 },
  balanced: { medium: 4, high: 7 },
  high: { medium: 3, high: 6 },
}

export const RISK_THRESHOLDS = RISK_BANDS.balanced

export function riskBands(sensitivity: Sensitivity): RiskBands {
  return RISK_BANDS[sensitivity]
}

export function riskFromScore(
  score: number,
  sensitivity: Sensitivity = 'balanced'
): RiskLevel {
  const bands = riskBands(sensitivity)
  if (score >= bands.high) return 'high'
  if (score >= bands.medium) return 'medium'
  if (score > 0) return 'low'
  return 'none'
}

export const riskLabels: Record<RiskLevel, string> = {
  none: 'Sin riesgo',
  low: 'Riesgo bajo',
  medium: 'Riesgo medio',
  high: 'Riesgo alto',
  critical: 'Riesgo crítico',
}

export const riskShortLabels: Record<RiskLevel, string> = {
  none: 'Sin riesgo',
  low: 'Bajo',
  medium: 'Medio',
  high: 'Alto',
  critical: 'Crítico',
}

export const riskDescriptions: Record<RiskLevel, string> = {
  none: 'No se detectaron señales relevantes en este sitio.',
  low: 'Se detectaron señales menores que no requieren interrumpir la navegación.',
  medium: 'Hay señales que conviene revisar antes de continuar.',
  high: 'Se combinaron varios indicadores de riesgo alto.',
  critical: 'Se cumplieron condiciones críticas de suplantación o robo de credenciales.',
}

export const resultLabels: Record<AnalysisResult, string> = {
  allowed: 'Permitido',
  warned: 'Advertencia',
  blocked: 'Bloqueado',
}

export const actionLabels: Record<ProtectionAction, string> = {
  allow: 'Permitir',
  warn: 'Advertir',
  block: 'Bloquear',
}

export const categoryLabels: Record<RuleCategory, string> = {
  url: 'Estructura de la URL',
  connection: 'Conexión y dominio',
  content: 'Contenido y suplantación',
}

export const categoryDescriptions: Record<RuleCategory, string> = {
  url: 'Cómo está construida la dirección que visitas.',
  connection: 'La legitimidad del dominio y de su conexión.',
  content: 'Señales de imitación y formularios que piden datos.',
}

export function ruleCategory(code: string): RuleCategory {
  const number = Number(code.replace('IND', ''))
  if (number <= 4) return 'url'
  if (number <= 6) return 'connection'
  return 'content'
}

export function ruleDetail(rule: Rule): string {
  const entries = Object.entries(rule.parameters)
  if (entries.length === 0) return 'Sin parámetros adicionales.'
  return entries
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
    .join(' · ')
}

export function eventResult(
  action: ProtectionAction,
  userDecision: UserDecision
): AnalysisResult {
  if (userDecision) return userDecision
  if (action === 'block') return 'blocked'
  if (action === 'warn') return 'warned'
  return 'allowed'
}

export function resultFromDecision(decision: UserDecision): AnalysisResult | null {
  return decision
}

export function clampScore(score: number, maxScore = MAX_SCORE): number {
  return Math.max(0, Math.min(maxScore, Math.round(score)))
}

export function getRecommendation(
  risk: RiskLevel,
  result: AnalysisResult
): string {
  if (result === 'blocked' || risk === 'high' || risk === 'critical') {
    return 'No continúes a este sitio. Vuelve a una página segura y, si el acceso era necesario, verifica la dirección con tu equipo de TI.'
  }
  if (result === 'warned' || risk === 'medium') {
    return 'Comprueba el dominio antes de introducir datos. Si no lo esperabas, cierra la página y vuelve a un sitio de confianza.'
  }
  return 'Puedes continuar con normalidad. WebGuard seguirá analizando la navegación de esta pestaña.'
}
