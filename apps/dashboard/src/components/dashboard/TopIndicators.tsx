import { ArrowUpRight, ListChecks } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Rule, TopIndicator } from '../../types'
import { EmptyState } from '../ui/EmptyState'

export function TopIndicators({
  indicators,
  rules,
}: {
  indicators: TopIndicator[]
  rules: Rule[]
}) {
  const max = Math.max(...indicators.map((indicator) => indicator.count), 1)

  return (
    <div className="top-indicators">
      <div className="panel-heading">
        <div>
          <h3 className="panel-title">Indicadores más frecuentes</h3>
          <p className="panel-subtitle">Señales detectadas en el periodo seleccionado.</p>
        </div>
        <Link to="/rules" className="text-link">
          Ver reglas <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {indicators.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Sin indicadores"
          description="No hay señales registradas en este periodo."
        />
      ) : (
        <ul className="top-indicators__list">
          {indicators.map((indicator) => {
            const rule = rules.find((candidate) => candidate.code === indicator.code)
            return (
              <li key={indicator.code}>
                <div className="top-indicators__row">
                  <span className="mono-label">{indicator.code}</span>
                  <span className="top-indicators__name">{rule?.name ?? indicator.code}</span>
                  <span className="top-indicators__count">{indicator.count}</span>
                </div>
                <div className="top-indicators__track" aria-hidden="true">
                  <span style={{ width: `${(indicator.count / max) * 100}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
