import { ArrowLeft, ExternalLink, FileWarning, ShieldX } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { SecurityEvent } from '../../types'
import { formatDateOnly, formatRelative, formatTime } from '../../lib/format'
import { eventResult, getRecommendation, riskDescriptions } from '../../lib/risk'
import { Button, ButtonLink } from '../ui/Button'
import { RiskBadge, ResultBadge } from '../ui/Badge'
import { ScoreMeter } from '../ui/ScoreMeter'
import { IndicatorList } from '../ui/IndicatorList'

interface EventDetailProps {
  event: SecurityEvent
  onClose: () => void
}

const decisionLabels: Record<'allowed' | 'warned' | 'blocked', string> = {
  allowed: 'Permitida',
  warned: 'Continuó tras la advertencia',
  blocked: 'Permaneció bloqueado',
}

export function EventDetail({ event, onClose }: EventDetailProps) {
  const result = eventResult(event.action, event.userDecision)
  const decision = event.userDecision
    ? decisionLabels[event.userDecision]
    : 'Sin decisión registrada'

  return (
    <div className="event-detail">
      <div className="event-detail__top">
        <div className="event-detail__badges">
          <RiskBadge risk={event.riskLevel} />
          <ResultBadge result={result} />
        </div>
        <span className="event-detail__id">{event.id}</span>
      </div>

      <div className="event-detail__site">
        <h3 title={event.domain}>{event.domain}</h3>
        <p className="mono-url" title={event.reducedUrl}>{event.reducedUrl}</p>
        <p className="event-detail__time">
          {formatDateOnly(event.occurredAt)} · {formatRelative(event.occurredAt)} · {formatTime(event.occurredAt)}
        </p>
      </div>

      <dl className="event-detail__meta">
        <div>
          <dt>Navegador</dt>
          <dd>{event.browser === 'chrome' ? 'Google Chrome' : event.browser}</dd>
        </div>
        <div>
          <dt>Decisión del usuario</dt>
          <dd>{decision}</dd>
        </div>
      </dl>

      <ScoreMeter
        score={event.score}
        maxScore={event.maxPossibleScore}
        sensitivity={event.sensitivity}
        label="Puntuación del evento"
      />

      <div className="event-detail__summary">
        <h4>Resumen del análisis</h4>
        <p>{riskDescriptions[event.riskLevel]}</p>
        <p>{getRecommendation(event.riskLevel, result)}</p>
      </div>

      <div className="event-detail__section">
        <div className="section-heading">
          <h4>Indicadores detectados</h4>
          <span>{event.indicators.length} en total</span>
        </div>
        <IndicatorList indicators={event.indicators} variant="full" />
      </div>

      {event.criticalConditions.length > 0 ? (
        <div className="event-detail__section">
          <div className="section-heading">
            <h4>Condiciones críticas</h4>
            <span>{event.criticalConditions.length} en total</span>
          </div>
          <ul className="indicator-list indicator-list--full">
            {event.criticalConditions.map((condition) => (
              <li className="indicator" key={condition.code}>
                <span className="indicator__id">{condition.code}</span>
                <span className="indicator__body">
                  <span className="indicator__name">{condition.name}</span>
                  <span className="indicator__description">{condition.reason}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="event-detail__actions">
        {event.riskLevel === 'high' || event.riskLevel === 'critical' ? (
          <ButtonLink to="/settings" variant="secondary" size="sm">
            <ShieldX size={15} aria-hidden="true" />
            Revisar configuración
          </ButtonLink>
        ) : event.riskLevel === 'medium' ? (
          <ButtonLink to="/settings" variant="secondary" size="sm">
            <FileWarning size={15} aria-hidden="true" />
            Revisar configuración
          </ButtonLink>
        ) : null}
        <ButtonLink to={`/rules?highlight=${event.indicators[0]?.code ?? ''}`} variant="ghost" size="sm">
          Ver reglas de detección
          <ExternalLink size={14} aria-hidden="true" />
        </ButtonLink>
      </div>

      <div className="event-detail__back">
        <Button variant="quiet" size="sm" onClick={onClose}>
          <ArrowLeft size={14} aria-hidden="true" />
          Volver al historial
        </Button>
        <Link to="/events" className="text-link" onClick={onClose}>
          Cerrar detalle
        </Link>
      </div>
    </div>
  )
}
