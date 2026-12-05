import { useMemo, useState, type CSSProperties } from 'react'
import type { RiskLevel, SecurityEvent } from '../../types'
import { cx } from '../../lib/cx'

const WINDOW_MS = 24 * 60 * 60 * 1000
const BUCKETS = 48

const riskWeight: Record<RiskLevel, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
}

export function Watchline({
  enabled,
  events,
}: {
  enabled: boolean
  events: SecurityEvent[]
}) {
  const [now] = useState(() => Date.now())
  const buckets = useMemo(() => {
    const values: RiskLevel[] = Array.from({ length: BUCKETS }, () => 'none')
    const touched = new Set<number>()

    events.forEach((event) => {
      const age = now - new Date(event.occurredAt).getTime()
      if (age < 0 || age > WINDOW_MS) return
      const index = Math.min(
        BUCKETS - 1,
        Math.max(0, BUCKETS - 1 - Math.floor(age / (WINDOW_MS / BUCKETS)))
      )
      if (!touched.has(index) || riskWeight[event.riskLevel] > riskWeight[values[index]]) {
        values[index] = event.riskLevel
      }
      touched.add(index)
    })

    return values.map((risk, index) => ({ risk, active: touched.has(index), index }))
  }, [events, now])

  return (
    <div className={cx('watchline', !enabled && 'is-paused')}>
      <div className="watchline__head">
        <span>Actividad de las últimas 24 horas</span>
        <span className="watchline__legend">
          <span><i className="dot dot--safe" />Sin riesgo</span>
          <span><i className="dot dot--medium" />Medio</span>
          <span><i className="dot dot--high" />Alto</span>
        </span>
      </div>
      <div
        className="watchline__track"
        role="img"
        aria-label={`Línea de actividad de las últimas 24 horas con ${buckets.filter((bucket) => bucket.active).length} marcas de eventos.`}
      >
        {buckets.map((bucket) => (
          <span
            key={bucket.index}
            className={cx(
              'watchline__tick',
              bucket.active && `is-${bucket.risk}`,
              bucket.active && 'is-active'
            )}
            style={{ '--i': bucket.index } as CSSProperties}
            title={
              bucket.active
                ? `Evento de riesgo ${bucket.risk === 'none' || bucket.risk === 'low' ? 'bajo' : bucket.risk === 'medium' ? 'medio' : bucket.risk === 'high' ? 'alto' : 'crítico'}`
                : 'Sin eventos'
            }
          />
        ))}
      </div>
      <div className="watchline__scale">
        <span>Hace 24 h</span>
        <span>Ahora</span>
      </div>
      {!enabled ? (
        <p className="watchline__paused">La protección está en pausa: no se registran nuevos eventos.</p>
      ) : null}
    </div>
  )
}
