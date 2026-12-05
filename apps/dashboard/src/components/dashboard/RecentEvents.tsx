import { ArrowRight, Inbox } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { SecurityEvent } from '../../types'
import { formatRelative } from '../../lib/format'
import { eventResult } from '../../lib/risk'
import { RiskBadge, ResultBadge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'

export function RecentEvents({ events }: { events: SecurityEvent[] }) {
  const visible = events.slice(0, 6)

  return (
    <div className="recent-events">
      <div className="panel-heading">
        <div>
          <h3 className="panel-title">Eventos recientes</h3>
          <p className="panel-subtitle">Últimos análisis registrados en la API.</p>
        </div>
        <Link to="/events" className="text-link">
          Ver historial completo <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Todavía no hay eventos"
          description="Cuando la extensión sincronice un análisis aparecerá en este panel."
        />
      ) : (
        <>
          <div className="recent-events__head" aria-hidden="true">
            <span>Sitio</span>
            <span>Riesgo</span>
            <span>Resultado</span>
            <span>Hace</span>
            <span />
          </div>

          <ul className="recent-events__list">
            {visible.map((event) => (
              <li key={event.id}>
                <Link to={`/events/${event.id}`} className="recent-events__row">
                  <span className="recent-events__site">
                    <span className="recent-events__domain">{event.domain}</span>
                    <span className="recent-events__meta">
                      {event.id.slice(0, 8)} · {event.indicators.length} indicadores
                    </span>
                  </span>
                  <span>
                    <RiskBadge risk={event.riskLevel} short size="sm" />
                  </span>
                  <span>
                    <ResultBadge result={eventResult(event.action, event.userDecision)} />
                  </span>
                  <span className="recent-events__time">{formatRelative(event.occurredAt)}</span>
                  <ArrowRight className="recent-events__arrow" size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
