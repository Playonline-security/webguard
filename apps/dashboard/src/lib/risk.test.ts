import { describe, expect, it } from 'vitest'
import { eventResult, riskBands, riskFromScore } from './risk'

describe('bandas de riesgo', () => {
  it('aplica los umbrales aprobados por sensibilidad', () => {
    expect(riskBands('low')).toEqual({ medium: 5, high: 9 })
    expect(riskBands('balanced')).toEqual({ medium: 4, high: 7 })
    expect(riskBands('high')).toEqual({ medium: 3, high: 6 })
  })

  it('clasifica puntuaciones con la sensibilidad indicada', () => {
    expect(riskFromScore(0, 'balanced')).toBe('none')
    expect(riskFromScore(3, 'balanced')).toBe('low')
    expect(riskFromScore(4, 'balanced')).toBe('medium')
    expect(riskFromScore(7, 'balanced')).toBe('high')
    expect(riskFromScore(4, 'high')).toBe('medium')
    expect(riskFromScore(6, 'high')).toBe('high')
  })

  it('prioriza la decision del usuario sobre la accion original', () => {
    expect(eventResult('warn', 'warned')).toBe('warned')
    expect(eventResult('warn', null)).toBe('warned')
    expect(eventResult('allow', 'blocked')).toBe('blocked')
  })
})
