import type { DashboardData, RiskLevel } from '../../types'
import { formatNumber } from '../../lib/format'

const segments: Array<{ key: RiskLevel; label: string; className: string }> = [
  { key: 'none', label: 'Sin riesgo', className: 'safe' },
  { key: 'low', label: 'Riesgo bajo', className: 'safe' },
  { key: 'medium', label: 'Riesgo medio', className: 'medium' },
  { key: 'high', label: 'Riesgo alto', className: 'high' },
  { key: 'critical', label: 'Riesgo crítico', className: 'high' },
]

export function RiskDistribution({ data }: { data: DashboardData }) {
  const total = data.totalAnalyzed || 0
  const visibleSegments = segments.filter(
    (segment) => (data.riskDistribution[segment.key] ?? 0) > 0
  )

  return (
    <div className="risk-distribution">
      <div className="panel-heading">
        <div>
          <h3 className="panel-title">Distribución por riesgo</h3>
          <p className="panel-subtitle">
            Resultado de las navegaciones analizadas en {data.period}.
          </p>
        </div>
      </div>

      {visibleSegments.length === 0 ? (
        <p className="risk-distribution__empty">
          Sin navegaciones registradas en este periodo.
        </p>
      ) : (
        <>
          <div
            className="risk-distribution__bar"
            role="img"
            aria-label={visibleSegments
              .map(
                (segment) =>
                  `${formatNumber(data.riskDistribution[segment.key] ?? 0)} ${segment.label.toLowerCase()}`
              )
              .join(', ')}
          >
            {visibleSegments.map((segment) => {
              const value = data.riskDistribution[segment.key] ?? 0
              const width = (value / total) * 100
              return (
                <span
                  key={segment.key}
                  className={`risk-distribution__segment is-${segment.className}`}
                  style={{ width: `${width}%` }}
                  title={`${segment.label}: ${formatNumber(value)}`}
                />
              )
            })}
          </div>

          <ul className="risk-distribution__list">
            {visibleSegments.map((segment) => {
              const value = data.riskDistribution[segment.key] ?? 0
              const percent = (value / total) * 100
              return (
                <li key={segment.key}>
                  <span className="risk-distribution__label">
                    <i className={`dot dot--${segment.className}`} aria-hidden="true" />
                    {segment.label}
                  </span>
                  <span className="risk-distribution__numbers">
                    <strong>{formatNumber(value)}</strong>
                    <span>{percent.toLocaleString('es-CL', { maximumFractionDigits: 1 })} %</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <div className="risk-distribution__foot">
        <span>Total de navegaciones</span>
        <strong>{formatNumber(data.totalAnalyzed)}</strong>
      </div>
    </div>
  )
}
