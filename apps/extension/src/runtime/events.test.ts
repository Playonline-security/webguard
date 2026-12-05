import { describe, expect, it } from 'vitest'
import type { DetectionResult } from '../engine'
import { buildEventPayload, sameDetection } from './events'

const result: DetectionResult = {
  domain: 'login.example.test',
  reducedUrl: 'http://login.example.test/collect',
  path: '/collect',
  score: 4,
  maxPossibleScore: 16,
  sensitivity: 'balanced',
  riskLevel: 'critical',
  action: 'block',
  indicators: [
    {
      code: 'IND05',
      name: 'Navegacion sin HTTPS',
      weight: 1,
      reason: 'HTTP simple',
    },
    {
      code: 'IND09',
      name: 'Formulario sensible',
      weight: 3,
      reason: 'Credenciales a destino riesgoso',
    },
  ],
  criticalConditions: ['CC03'],
  listMatch: 'none',
  stage: 'dom',
  analyzedAt: '2026-12-02T10:00:00.000Z',
  configVersion: 7,
  actionReason: 'Condicion critica: CC03',
}

describe('adaptador de eventos', () => {
  it('construye el payload camelCase con condiciones criticas expandidas', () => {
    const payload = buildEventPayload(result, 'inst-1', 'event-1', 2)
    expect(payload.id).toBe('event-1')
    expect(payload.revision).toBe(2)
    expect(payload.userDecision).toBe('blocked')
    expect(payload.criticalConditions).toEqual([
      {
        code: 'CC03',
        name: 'Credenciales enviadas por HTTP',
        reason: 'Envio de credenciales sin cifrar',
      },
    ])
    expect(payload.score).toBe(4)
  })

  it('detecta cambios de contenido sin comparar fecha ni revision', () => {
    const left = buildEventPayload(result, 'inst-1', 'event-1', 1)
    const right = {
      ...buildEventPayload(
        { ...result, analyzedAt: '2026-12-02T10:05:00.000Z' },
        'inst-1',
        'event-1',
        2
      ),
    }
    expect(sameDetection(left, right)).toBe(true)
    const changed = { ...right, score: 5 }
    expect(sameDetection(left, changed)).toBe(false)
  })

  it('marca advertencias sin decision explicita', () => {
    const payload = buildEventPayload(
      { ...result, action: 'warn', riskLevel: 'medium', criticalConditions: [] },
      'inst-1',
      'event-2',
      1
    )
    expect(payload.userDecision).toBeNull()
  })
})
