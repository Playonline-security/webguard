import { useState } from 'react'
import { Activity, Gauge, Globe2, RefreshCw, ShieldX, TriangleAlert } from 'lucide-react'
import { useDashboard, usePatchSettings, useRules, useSettings } from '../api/hooks'
import { useToast } from '../context/useToast'
import type { Period } from '../types'
import { formatNumber } from '../lib/format'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { PageHeader } from '../components/layout/PageHeader'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { Modal } from '../components/ui/Modal'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ProtectionBand } from '../components/dashboard/ProtectionBand'
import { ActivityChart } from '../components/dashboard/ActivityChart'
import { RiskDistribution } from '../components/dashboard/RiskDistribution'
import { RecentEvents } from '../components/dashboard/RecentEvents'
import { TopIndicators } from '../components/dashboard/TopIndicators'

const periodOptions: Array<{ value: Period; label: string }> = [
  { value: '24h', label: '24 h' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
]

const periodLabels: Record<Period, string> = {
  '24h': 'últimas 24 horas',
  '7d': 'últimos 7 días',
  '30d': 'últimos 30 días',
}

export function DashboardPage() {
  useDocumentTitle('WebGuard · Resumen de protección')
  const settingsQuery = useSettings()
  const rulesQuery = useRules()
  const patchSettings = usePatchSettings()
  const { pushToast } = useToast()
  const [period, setPeriod] = useState<Period>('30d')
  const [pauseOpen, setPauseOpen] = useState(false)
  const activeDashboard = useDashboard(period)
  const data = activeDashboard.data
  const settings = settingsQuery.data
  const protectionEnabled = settings?.protectionEnabled ?? false

  const changeProtection = (enabled: boolean) => {
    patchSettings.mutate(
      { protectionEnabled: enabled },
      {
        onSuccess: () => {
          pushToast({
            title: enabled ? 'Protección activada' : 'Protección pausada',
            description: enabled
              ? 'WebGuard volverá a analizar la navegación en este navegador.'
              : 'No se analizarán páginas nuevas hasta que la reactives.',
            tone: enabled ? 'success' : 'warning',
          })
        },
        onError: (error) => {
          pushToast({
            title: 'No se pudo actualizar la protección',
            description: error.message,
            tone: 'error',
          })
        },
      }
    )
  }

  const handleProtectionToggle = () => {
    if (protectionEnabled) {
      setPauseOpen(true)
      return
    }
    changeProtection(true)
  }

  const confirmPause = () => {
    setPauseOpen(false)
    changeProtection(false)
  }

  if (settingsQuery.isPending || rulesQuery.isPending) {
    return (
      <div className="page-stack">
        <PageHeader title="Resumen de protección" description="Actividad de WebGuard en este navegador." />
        <div className="panel">
          <EmptyState
            icon={RefreshCw}
            title="Cargando configuración"
            description="Consultando el estado real de la API de WebGuard."
          />
        </div>
      </div>
    )
  }

  if (settingsQuery.isError || rulesQuery.isError) {
    return (
      <div className="page-stack">
        <PageHeader title="Resumen de protección" description="Actividad de WebGuard en este navegador." />
        <div className="panel">
          <EmptyState
            icon={ShieldX}
            title="No se pudo cargar la configuración"
            description={settingsQuery.error?.message ?? rulesQuery.error?.message ?? 'Revisa que la API esté disponible.'}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void settingsQuery.refetch()
                  void rulesQuery.refetch()
                }}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Reintentar
              </Button>
            }
          />
        </div>
      </div>
    )
  }

  const riskDistribution = data?.riskDistribution ?? {
    none: 0,
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  }
  const threats = riskDistribution.medium + riskDistribution.high + riskDistribution.critical
  const analyzed = data?.totalAnalyzed ?? 0
  const blocked = data?.blocked ?? 0

  const kpis = [
    {
      label: 'Navegaciones analizadas',
      value: formatNumber(analyzed),
      caption: periodLabels[period],
      icon: Globe2,
    },
    {
      label: 'Amenazas detectadas',
      value: formatNumber(threats),
      caption: 'Riesgo medio, alto o crítico',
      icon: TriangleAlert,
    },
    {
      label: 'Sitios bloqueados',
      value: formatNumber(blocked),
      caption: 'Bloqueos efectivos registrados',
      icon: ShieldX,
    },
    {
      label: 'Dominios únicos',
      value: formatNumber(data?.distinctDomains ?? 0),
      caption: 'Dominios distintos en el periodo',
      icon: Gauge,
    },
  ]

  return (
    <div className="page-stack">
      <PageHeader
        title="Resumen de protección"
        description="Actividad real de WebGuard registrada por la API."
        actions={
          <div className="page-header__control">
            <span className="page-header__control-label">Periodo</span>
            <SegmentedControl
              label="Periodo de las estadísticas"
              options={periodOptions}
              value={period}
              onChange={setPeriod}
            />
          </div>
        }
      />

      <ProtectionBand
        analyzed={analyzed}
        threats={threats}
        blocked={blocked}
        enabled={protectionEnabled}
        onToggle={handleProtectionToggle}
        events={data?.recentEvents ?? []}
      />

      <section className="stat-strip" aria-label="Indicadores principales">
        {kpis.map((kpi) => (
          <article className="stat" key={kpi.label}>
            <div className="stat__top">
              <span className="stat__icon">
                <kpi.icon size={18} aria-hidden="true" />
              </span>
              <span className="stat__delta stat__delta--static">
                {activeDashboard.isFetching ? 'Actualizando' : 'Periodo'}
              </span>
            </div>
            <p className="stat__label">{kpi.label}</p>
            <p className="stat__value">{kpi.value}</p>
            <p className="stat__caption">{kpi.caption}</p>
          </article>
        ))}
      </section>

      {activeDashboard.isError ? (
        <div className="panel">
          <EmptyState
            icon={ShieldX}
            title="No se pudieron cargar las métricas"
            description={activeDashboard.error.message}
            action={
              <Button variant="secondary" size="sm" onClick={() => void activeDashboard.refetch()}>
                <RefreshCw size={15} aria-hidden="true" />
                Reintentar
              </Button>
            }
          />
        </div>
      ) : activeDashboard.isPending || !data ? (
        <div className="panel">
          <EmptyState
            icon={RefreshCw}
            title="Cargando métricas"
            description="Consultando el resumen real de protección."
          />
        </div>
      ) : (
        <div className="dashboard-grid">
          <section className="panel panel--chart">
            <ActivityChart data={data} />
          </section>
          <section className="panel">
            <RiskDistribution data={data} />
          </section>
          <section className="panel panel--events">
            <RecentEvents events={data.recentEvents} />
          </section>
          <section className="panel">
            <TopIndicators indicators={data.topIndicators} rules={rulesQuery.data ?? []} />
          </section>
        </div>
      )}

      <div className="page-note">
        <Activity size={15} aria-hidden="true" />
        <span>
          Datos provenientes de la API de WebGuard. Sin métricas de demostración.
          {activeDashboard.isStale ? ' La información puede estar desactualizada.' : ''}
        </span>
      </div>

      <Modal
        open={pauseOpen}
        onClose={() => setPauseOpen(false)}
        title="Pausar la protección"
        description="WebGuard dejará de analizar páginas nuevas hasta que vuelvas a activarla."
        tone="danger"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPauseOpen(false)}>
              Mantener activa
            </Button>
            <Button variant="danger" onClick={confirmPause} disabled={patchSettings.isPending}>
              Pausar protección
            </Button>
          </>
        }
      >
        <div className="pause-summary">
          <span className="pause-summary__icon">
            <ShieldX size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="pause-summary__title">La navegación continuará sin advertencias</p>
            <p className="pause-summary__copy">
              Los eventos anteriores se conservan. Esta acción modifica la configuración real de la
              API y puede revertirse desde el panel o la configuración.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
