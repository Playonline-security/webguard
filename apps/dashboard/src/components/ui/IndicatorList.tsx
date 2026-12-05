import { CheckCircle2 } from 'lucide-react'
import type { EventIndicator } from '../../types'
import { cx } from '../../lib/cx'

interface IndicatorListProps {
  indicators: EventIndicator[]
  variant?: 'compact' | 'full'
  emptyLabel?: string
  className?: string
}

export function IndicatorList({
  indicators,
  variant = 'compact',
  emptyLabel = 'Sin indicadores detectados',
  className,
}: IndicatorListProps) {
  if (indicators.length === 0) {
    return (
      <div className={cx('indicator-empty', className)}>
        <CheckCircle2 size={17} aria-hidden="true" />
        <span>{emptyLabel}</span>
      </div>
    )
  }

  return (
    <ul className={cx('indicator-list', `indicator-list--${variant}`, className)}>
      {indicators.map((indicator) => (
        <li className="indicator" key={indicator.code}>
          <span className="indicator__id">{indicator.code}</span>
          <span className="indicator__body">
            <span className="indicator__name">{indicator.name}</span>
            {variant === 'full' ? (
              <span className="indicator__description">{indicator.reason}</span>
            ) : null}
          </span>
          <span className="indicator__points">+{indicator.weight}</span>
        </li>
      ))}
    </ul>
  )
}
