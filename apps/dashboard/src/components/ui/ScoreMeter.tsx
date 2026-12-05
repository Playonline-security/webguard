import type { Sensitivity } from '../../types'
import { clampScore, MAX_SCORE, riskBands, riskFromScore } from '../../lib/risk'
import { cx } from '../../lib/cx'

interface ScoreMeterProps {
  score: number
  maxScore?: number
  sensitivity?: Sensitivity
  label?: string
  showZones?: boolean
  compact?: boolean
  className?: string
}

export function ScoreMeter({
  score,
  maxScore = MAX_SCORE,
  sensitivity = 'balanced',
  label = 'Puntuación de riesgo',
  showZones = true,
  compact = false,
  className,
}: ScoreMeterProps) {
  const safeScore = clampScore(score, maxScore)
  const risk = riskFromScore(safeScore, sensitivity)
  const bands = riskBands(sensitivity)
  const percent = maxScore > 0 ? (safeScore / maxScore) * 100 : 0
  const mediumPercent = maxScore > 0 ? (bands.medium / maxScore) * 100 : 0
  const highPercent = maxScore > 0 ? (bands.high / maxScore) * 100 : 0

  return (
    <div className={cx('score-meter', compact && 'score-meter--compact', className)}>
      <div className="score-meter__head">
        <span>{label}</span>
        <strong className={`score-meter__value score-meter__value--${risk}`}>
          {safeScore}
          <span>/{maxScore}</span>
        </strong>
      </div>
      <div
        className="score-meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={maxScore}
        aria-valuenow={safeScore}
      >
        <div
          className={cx('score-meter__fill', `score-meter__fill--${risk}`)}
          style={{ width: `${percent}%` }}
        />
        <span
          className="score-meter__tick"
          style={{ left: `${mediumPercent}%` }}
          aria-hidden="true"
        />
        <span
          className="score-meter__tick"
          style={{ left: `${highPercent}%` }}
          aria-hidden="true"
        />
      </div>
      {showZones ? (
        <div className="score-meter__zones" aria-hidden="true">
          <span>Sin riesgo 0</span>
          <span>Medio desde {bands.medium}</span>
          <span>Alto desde {bands.high}</span>
        </div>
      ) : null}
    </div>
  )
}
