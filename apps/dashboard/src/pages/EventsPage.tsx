import { useState } from 'react'
import { ChevronLeft, ChevronRight, Download, RefreshCw, SearchX, ShieldX } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import { useEvent, useEvents } from '../api/hooks'
import { useToast } from '../context/useToast'
import {
  EventFilters,
  type EventSort,
  type ResultFilter,
  type RiskFilter,
} from '../components/events/EventFilters'
import { EventTable } from '../components/events/EventTable'
import { EventDetail } from '../components/events/EventDetail'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Drawer } from '../components/ui/Drawer'
import { formatNumber } from '../lib/format'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const PAGE_SIZE = 10

function sortParams(sort: EventSort): { sortBy: string; sortOrder: 'asc' | 'desc' } {
  if (sort === 'score') return { sortBy: 'score', sortOrder: 'desc' }
  if (sort === 'oldest') return { sortBy: 'occurredAt', sortOrder: 'asc' }
  return { sortBy: 'occurredAt', sortOrder: 'desc' }
}

export function EventsPage() {
  useDocumentTitle('WebGuard · Historial')
  const { eventId } = useParams()
  const navigate = useNavigate()
  const { pushToast } = useToast()

  const [search, setSearch] = useState('')
  const [risk, setRisk] = useState<RiskFilter>('all')
  const [result, setResult] = useState<ResultFilter>('all')
  const [sort, setSort] = useState<EventSort>('newest')
  const [page, setPage] = useState(1)

  const ordering = sortParams(sort)
  const query = {
    page,
    pageSize: PAGE_SIZE,
    search: search.trim() || undefined,
    riskLevel: risk === 'all' ? undefined : risk,
    action: result === 'all' ? undefined : result,
    ...ordering,
  }
  const eventsQuery = useEvents(query)
  const detailQuery = useEvent(eventId)
  const data = eventsQuery.data
  const items = data?.items ?? []
  const totalPages = Math.max(1, data?.totalPages ?? 0)
  const hasActiveFilters = search.trim() !== '' || risk !== 'all' || result !== 'all'

  const updateSearch = (value: string) => {
    setSearch(value)
    setPage(1)
  }

  const updateRisk = (value: RiskFilter) => {
    setRisk(value)
    setPage(1)
  }

  const updateResult = (value: ResultFilter) => {
    setResult(value)
    setPage(1)
  }

  const updateSort = (value: EventSort) => {
    setSort(value)
    setPage(1)
  }

  const clearFilters = () => {
    setSearch('')
    setRisk('all')
    setResult('all')
    setSort('newest')
    setPage(1)
  }

  const exportCsv = async () => {
    try {
      const blob = await api.exportEvents({
        search: search.trim() || undefined,
        riskLevel: risk === 'all' ? undefined : risk,
        action: result === 'all' ? undefined : result,
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `webguard-eventos-${new Date().toISOString().slice(0, 10)}.csv`
      anchor.click()
      URL.revokeObjectURL(url)
      pushToast({
        title: 'Exportación preparada',
        description: 'El CSV se generó desde la API con los filtros actuales.',
        tone: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'No se pudo exportar',
        description: error instanceof Error ? error.message : 'Error desconocido',
        tone: 'error',
      })
    }
  }

  const riskCounts = items.reduce(
    (counts, event) => {
      if (event.riskLevel === 'none' || event.riskLevel === 'low') counts.safe += 1
      else if (event.riskLevel === 'medium') counts.medium += 1
      else counts.high += 1
      return counts
    },
    { safe: 0, medium: 0, high: 0 }
  )

  return (
    <div className="page-stack">
      <PageHeader
        title="Historial de eventos"
        description="Consulta los sitios analizados, el nivel de riesgo asignado y los indicadores detectados."
        actions={
          <Button variant="secondary" onClick={() => void exportCsv()} disabled={!data || data.total === 0}>
            <Download size={16} aria-hidden="true" />
            Exportar CSV
          </Button>
        }
      />

      <div className="event-summary">
        <div>
          <span className="event-summary__value">{formatNumber(data?.total ?? 0)}</span>
          <span className="event-summary__label">eventos registrados</span>
        </div>
        <div className="event-summary__legend">
          <span><i className="dot dot--safe" /> {riskCounts.safe} sin riesgo</span>
          <span><i className="dot dot--medium" /> {riskCounts.medium} medio</span>
          <span><i className="dot dot--high" /> {riskCounts.high} alto o crítico</span>
        </div>
        <span className="event-summary__note">
          {data ? `Página ${data.page} de ${Math.max(data.totalPages, 1)} · datos de la API` : 'Datos de la API'}
        </span>
      </div>

      <section className="panel panel--table">
        <EventFilters
          search={search}
          risk={risk}
          result={result}
          sort={sort}
          onSearchChange={updateSearch}
          onRiskChange={updateRisk}
          onResultChange={updateResult}
          onSortChange={updateSort}
          onClear={clearFilters}
          hasActiveFilters={hasActiveFilters}
        />

        {eventsQuery.isPending ? (
          <EmptyState
            icon={RefreshCw}
            title="Cargando historial"
            description="Consultando los eventos reales de la API."
          />
        ) : eventsQuery.isError ? (
          <EmptyState
            icon={ShieldX}
            title="No se pudo cargar el historial"
            description={eventsQuery.error.message}
            action={
              <Button variant="secondary" size="sm" onClick={() => void eventsQuery.refetch()}>
                <RefreshCw size={15} aria-hidden="true" />
                Reintentar
              </Button>
            }
          />
        ) : items.length > 0 ? (
          <>
            <EventTable events={items} />
            <div className="pagination">
              <span className="pagination__info">
                Mostrando {formatNumber((data?.page ?? 1) * PAGE_SIZE - PAGE_SIZE + 1)}–
                {formatNumber((data?.page ?? 1) * PAGE_SIZE - PAGE_SIZE + items.length)} de{' '}
                {formatNumber(data?.total ?? 0)}
              </span>
              <div className="pagination__controls">
                <button
                  type="button"
                  className="pagination__arrow"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page <= 1}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <span className="pagination__page is-active">{data?.page ?? 1}</span>
                <button
                  type="button"
                  className="pagination__arrow"
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  disabled={page >= totalPages}
                  aria-label="Página siguiente"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            icon={SearchX}
            title="No encontramos eventos"
            description="Prueba con otro dominio o cambia los filtros de riesgo y resultado."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            }
          />
        )}
      </section>

      <Drawer
        open={Boolean(eventId)}
        onClose={() => navigate('/events')}
        title="Detalle del evento"
      >
        {detailQuery.isPending ? (
          <EmptyState
            icon={RefreshCw}
            title="Cargando detalle"
            description="Consultando el evento en la API."
          />
        ) : detailQuery.isError ? (
          <EmptyState
            icon={ShieldX}
            title="No se pudo cargar el evento"
            description={detailQuery.error.message}
          />
        ) : detailQuery.data ? (
          <EventDetail event={detailQuery.data} onClose={() => navigate('/events')} />
        ) : null}
      </Drawer>
    </div>
  )
}
