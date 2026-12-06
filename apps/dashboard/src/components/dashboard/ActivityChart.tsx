import { useMemo, useState } from 'react'
import type { DashboardData, Period } from '../../types'
import { formatNumber } from '../../lib/format'
import { cx } from '../../lib/cx'

const WIDTH = 640
const HEIGHT = 232
const PADDING = { top: 20, right: 18, bottom: 32, left: 48 }

const hourFormatter = new Intl.DateTimeFormat('es-CL', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const dayFormatter = new Intl.DateTimeFormat('es-CL', {
  day: '2-digit',
  month: 'short',
})

// Los buckets diarios se interpretan al mediodía local para evitar
// cambios de fecha por zona horaria.
function bucketLabel(bucket: string, period: Period): string {
  const date = period !== '24h' && /^\d{4}-\d{2}-\d{2}$/.test(bucket)
    ? new Date(`${bucket}T12:00:00`)
    : new Date(bucket)
  if (Number.isNaN(date.getTime())) return bucket
  return period === '24h' ? hourFormatter.format(date) : dayFormatter.format(date)
}

function labelStride(period: Period, count: number): number {
  if (period === '24h') return 4
  if (period === '7d') return 1
  return Math.max(1, Math.round(count / 6))
}

// El paso del eje se redondea a 1, 2 o 5 para evitar marcas con valores
// poco legibles.
function niceStep(value: number): number {
  if (value <= 1) return 1
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)))
  const normalized = value / magnitude
  const multiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  return multiplier * magnitude
}

export function ActivityChart({ data }: { data: DashboardData }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const labels = data.trend.map((point) => bucketLabel(point.bucket, data.period))
  const analyzed = data.trend.map((point) => point.analyzed)
  const threats = data.trend.map((point) => point.warned + point.blocked)
  const stride = labelStride(data.period, labels.length)

  const chart = useMemo(() => {
    const innerWidth = WIDTH - PADDING.left - PADDING.right
    const innerHeight = HEIGHT - PADDING.top - PADDING.bottom
    const maxObserved = Math.max(...analyzed, 1)
    const stepValue = niceStep(maxObserved / 4)
    const maxValue = Math.max(4, stepValue * 4)
    const stepX = labels.length > 1 ? innerWidth / (labels.length - 1) : 0
    const points = analyzed.map((value, index) => ({
      x: PADDING.left + stepX * index,
      y: PADDING.top + innerHeight - (value / maxValue) * innerHeight,
      value,
      threat: threats[index] ?? 0,
      label: labels[index] ?? '',
    }))
    const line = points.map((point) => `${point.x},${point.y}`).join(' ')
    const area = `M ${PADDING.left} ${PADDING.top + innerHeight} L ${points
      .map((point) => `${point.x} ${point.y}`)
      .join(' L ')} L ${PADDING.left + innerWidth} ${PADDING.top + innerHeight} Z`
    const grid = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      y: PADDING.top + innerHeight * ratio,
      value: Math.round(maxValue * (1 - ratio)),
    }))
    return { innerWidth, innerHeight, maxValue, points, line, area, grid, stepX }
  }, [analyzed, labels, threats])

  const active = activeIndex !== null ? chart.points[activeIndex] : null
  const totalThreats = data.warned + data.blocked

  return (
    <div className="chart">
      <div className="chart__head">
        <div>
          <h3 className="panel-title">Navegaciones analizadas</h3>
          <p className="panel-subtitle">Volumen de navegaciones y amenazas por intervalo.</p>
        </div>
        <div className="chart__summary">
          <span className="chart__summary-value">{formatNumber(data.totalAnalyzed)}</span>
          <span className="chart__summary-label">
            navegaciones · {formatNumber(totalThreats)} amenazas
          </span>
        </div>
      </div>

      <div className="chart__canvas">
        {chart.points.length === 0 ? (
          <p className="chart__empty">Sin datos en este periodo.</p>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="chart__svg"
              role="img"
              aria-label={`Gráfico del periodo ${data.period}: ${data.totalAnalyzed} navegaciones analizadas y ${totalThreats} amenazas detectadas.`}
            >
              <text
                x={12}
                y={PADDING.top + chart.innerHeight / 2}
                textAnchor="middle"
                className="chart__axis-title"
                transform={`rotate(-90 12 ${PADDING.top + chart.innerHeight / 2})`}
              >
                Navegaciones
              </text>
              {chart.grid.map((line) => (
                <g key={line.y}>
                  <line
                    x1={PADDING.left}
                    x2={WIDTH - PADDING.right}
                    y1={line.y}
                    y2={line.y}
                    className="chart__grid"
                  />
                  <text x={PADDING.left - 10} y={line.y + 4} textAnchor="end" className="chart__axis">
                    {formatNumber(line.value)}
                  </text>
                </g>
              ))}

              <path d={chart.area} className="chart__area" />
              <polyline points={chart.line} className="chart__line" fill="none" />

              {chart.points.map((point, index) => (
                <g key={`${point.label}-${index}`}>
                  <rect
                    x={point.x - chart.stepX / 2}
                    y={PADDING.top}
                    width={Math.max(chart.stepX, 20)}
                    height={chart.innerHeight}
                    className="chart__hit"
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                  >
                    <title>{`${point.label}: ${formatNumber(point.value)} navegaciones, ${point.threat} amenazas`}</title>
                  </rect>
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={activeIndex === index ? 5.5 : 3.2}
                    className={cx('chart__point', activeIndex === index && 'is-active')}
                  />
                  {index % stride === 0 || index === chart.points.length - 1 ? (
                    <text
                      x={point.x}
                      y={HEIGHT - 9}
                      textAnchor={index === 0 ? 'start' : index === chart.points.length - 1 ? 'end' : 'middle'}
                      className="chart__axis chart__axis--x"
                    >
                      {point.label}
                    </text>
                  ) : null}
                </g>
              ))}

              {active ? (
                <line
                  x1={active.x}
                  x2={active.x}
                  y1={PADDING.top}
                  y2={PADDING.top + chart.innerHeight}
                  className="chart__guide"
                />
              ) : null}
            </svg>
            {active ? (
              <div
                className="chart__tooltip"
                style={{
                  left: `${(active.x / WIDTH) * 100}%`,
                  top: `${(active.y / HEIGHT) * 100}%`,
                }}
              >
                <strong>{active.label}</strong>
                <span>{formatNumber(active.value)} navegaciones</span>
                <span>{active.threat} amenazas</span>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="chart__foot">
        <span>
          <i className="chart__key chart__key--line" aria-hidden="true" />
          Navegaciones analizadas
        </span>
        <span className="chart__foot-note">Periodo {data.period}</span>
      </div>
    </div>
  )
}
