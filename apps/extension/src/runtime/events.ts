import { browser } from 'wxt/browser'
import type { CriticalCode, DetectionResult } from '../engine'
import type { CriticalConditionPayload, EventPayload } from './types'

const INSTALLATION_KEY = 'wgInstallationId'

const CRITICAL_META: Record<
  CriticalCode,
  { name: string; reason: string }
> = {
  CC01: {
    name: 'Marca oficial en dominio no oficial',
    reason: 'Marca reconocida fuera de su dominio oficial',
  },
  CC02: {
    name: 'Formulario sensible hacia destino riesgoso',
    reason: 'Credenciales enviadas a un destino estructuralmente riesgoso',
  },
  CC03: {
    name: 'Credenciales enviadas por HTTP',
    reason: 'Envio de credenciales sin cifrar',
  },
}

export async function getInstallationId(): Promise<string> {
  const stored = await browser.storage.local.get(INSTALLATION_KEY)
  const existing = stored[INSTALLATION_KEY]
  if (typeof existing === 'string' && existing.length > 0) return existing
  const created = crypto.randomUUID()
  await browser.storage.local.set({ [INSTALLATION_KEY]: created })
  return created
}

function criticalConditions(
  codes: CriticalCode[]
): CriticalConditionPayload[] {
  return codes.map((code) => ({
    code,
    name: CRITICAL_META[code].name,
    reason: CRITICAL_META[code].reason,
  }))
}

export function buildEventPayload(
  result: DetectionResult,
  installationId: string,
  id: string,
  revision: number,
  userDecision?: EventPayload['userDecision']
): EventPayload {
  const decision =
    userDecision ??
    (result.action === 'allow'
      ? 'allowed'
      : result.action === 'block'
        ? 'blocked'
        : null)
  return {
    id,
    installationId,
    domain: result.domain,
    reducedUrl: result.reducedUrl,
    path: result.path,
    score: result.score,
    maxPossibleScore: result.maxPossibleScore,
    sensitivity: result.sensitivity,
    riskLevel: result.riskLevel,
    indicators: result.indicators,
    criticalConditions: criticalConditions(result.criticalConditions),
    action: result.action,
    userDecision: decision,
    listMatch: result.listMatch,
    browser: 'chrome',
    occurredAt: result.analyzedAt,
    configVersion: result.configVersion,
    revision,
  }
}

// La fecha y la revisión cambian aunque la detección sea equivalente;
// por eso no se comparan para decidir si hay un cambio real.
export function sameDetection(
  left: EventPayload,
  right: EventPayload
): boolean {
  return (
    left.domain === right.domain &&
    left.reducedUrl === right.reducedUrl &&
    left.path === right.path &&
    left.score === right.score &&
    left.maxPossibleScore === right.maxPossibleScore &&
    left.sensitivity === right.sensitivity &&
    left.riskLevel === right.riskLevel &&
    left.action === right.action &&
    left.listMatch === right.listMatch &&
    left.userDecision === right.userDecision &&
    JSON.stringify(left.indicators) === JSON.stringify(right.indicators) &&
    JSON.stringify(left.criticalConditions) ===
      JSON.stringify(right.criticalConditions)
  )
}
