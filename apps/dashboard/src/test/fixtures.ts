import type { SecurityEvent } from '@webguard/shared'

export function makeEvent(overrides: Partial<SecurityEvent> = {}): SecurityEvent {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    installationId: 'install-test',
    domain: 'warn.test',
    reducedUrl: 'http://warn.test:8787/t4',
    path: '/t4',
    score: 4,
    maxPossibleScore: 16,
    sensitivity: 'balanced',
    riskLevel: 'medium',
    indicators: [
      {
        code: 'IND05',
        name: 'Navegacion sin HTTPS',
        weight: 1,
        reason: 'La URL usa HTTP simple.',
      },
    ],
    criticalConditions: [],
    action: 'warn',
    userDecision: null,
    listMatch: 'none',
    browser: 'chrome',
    occurredAt: new Date().toISOString(),
    configVersion: 1,
    revision: 1,
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}
