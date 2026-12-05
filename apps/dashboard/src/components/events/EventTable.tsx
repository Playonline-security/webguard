import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { SecurityEvent } from '../../types'
import { formatShortDate, formatTime } from '../../lib/format'
import { eventResult } from '../../lib/risk'
import { RiskBadge, ResultBadge } from '../ui/Badge'

export function EventTable({ events }: { events: SecurityEvent[] }) {
  return (
    <div className="event-table">
      <div className="event-table__head" aria-hidden="true">
        <span>Sitio y URL</span>
        <span>Fecha</span>
        <span>Riesgo</span>
        <span>Resultado</span>
        <span>Indicadores</span>
        <span />
      </div>
      <ul className="event-table__body">
        {events.map((event) => (
          <li key={event.id}>
            <Link to={`/events/${event.id}`} className="event-row">
              <span className="event-row__site">
                <span className="event-row__domain" title={event.domain}>{event.domain}</span>
                <span className="event-row__url" title={event.reducedUrl}>{event.reducedUrl}</span>
              </span>
              <span className="event-row__date">
                <strong>{formatShortDate(event.occurredAt)}</strong>
                <span>{formatTime(event.occurredAt)}</span>
              </span>
              <span>
                <RiskBadge risk={event.riskLevel} size="sm" short />
              </span>
              <span>
                <ResultBadge result={eventResult(event.action, event.userDecision)} />
              </span>
              <span className="event-row__indicators">
                {event.indicators.length === 0 ? (
                  <span className="event-row__none">Ninguno</span>
                ) : (
                  <>
                    {event.indicators.slice(0, 3).map((indicator) => (
                      <span className="indicator-code" key={indicator.code}>
                        {indicator.code}
                      </span>
                    ))}
                    {event.indicators.length > 3 ? (
                      <span className="indicator-code indicator-code--more">
                        +{event.indicators.length - 3}
                      </span>
                    ) : null}
                  </>
                )}
              </span>
              <ChevronRight className="event-row__chevron" size={17} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
