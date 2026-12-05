import { useEffect, useMemo, useState } from 'react'
import {
  FileWarning,
  Globe2,
  Link2,
  ListFilter,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { usePatchRule, useRules, useSettings } from '../api/hooks'
import { useToast } from '../context/useToast'
import {
  categoryDescriptions,
  categoryLabels,
  riskBands,
  ruleCategory,
  ruleDetail,
} from '../lib/risk'
import type { Rule, RuleCategory } from '../types'
import { PageHeader } from '../components/layout/PageHeader'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { Switch } from '../components/ui/Switch'
import { EmptyState } from '../components/ui/EmptyState'
import { Button } from '../components/ui/Button'
import { cx } from '../lib/cx'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const categoryIcons: Record<RuleCategory, typeof Link2> = {
  url: Link2,
  connection: Globe2,
  content: FileWarning,
}

const categoryOrder: RuleCategory[] = ['url', 'connection', 'content']

type RuleFilter = 'all' | 'enabled' | 'disabled'

const EMPTY_RULES: Rule[] = []

export function RulesPage() {
  useDocumentTitle('WebGuard · Reglas de detección')
  const rulesQuery = useRules()
  const settingsQuery = useSettings()
  const patchRule = usePatchRule()
  const { pushToast } = useToast()
  const [searchParams] = useSearchParams()
  const highlight = searchParams.get('highlight')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<RuleFilter>('all')
  const rules = rulesQuery.data ?? EMPTY_RULES
  const sensitivity = settingsQuery.data?.sensitivity ?? 'balanced'
  const bands = riskBands(sensitivity)

  useEffect(() => {
    if (!highlight) return
    const target = document.getElementById(`rule-${highlight}`)
    if (target) {
      window.setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)
    }
  }, [highlight])

  const filteredRules = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rules.filter((rule) => {
      const matchesSearch =
        !query ||
        rule.code.toLowerCase().includes(query) ||
        rule.name.toLowerCase().includes(query) ||
        rule.description.toLowerCase().includes(query)
      const matchesFilter =
        filter === 'all' ||
        (filter === 'enabled' && rule.enabled) ||
        (filter === 'disabled' && !rule.enabled)
      return matchesSearch && matchesFilter
    })
  }, [rules, search, filter])

  const enabledCount = rules.filter((rule) => rule.enabled).length
  const activePoints = rules
    .filter((rule) => rule.enabled)
    .reduce((total, rule) => total + rule.weight, 0)
  const totalPoints = rules.reduce((total, rule) => total + rule.weight, 0)

  const handleToggle = (rule: Rule) => {
    patchRule.mutate(
      { code: rule.code, enabled: !rule.enabled },
      {
        onSuccess: () => {
          pushToast({
            title: rule.enabled ? `${rule.code} pausada` : `${rule.code} activada`,
            description: `${rule.name} ${rule.enabled ? 'dejará de sumar puntos' : 'volverá a participar en el análisis'}.`,
            tone: rule.enabled ? 'warning' : 'success',
          })
        },
        onError: (error) => {
          pushToast({
            title: 'No se pudo actualizar la regla',
            description: error.message,
            tone: 'error',
          })
        },
      }
    )
  }

  if (rulesQuery.isPending) {
    return (
      <div className="page-stack">
        <PageHeader title="Reglas de detección" description="Indicadores del motor heurístico." />
        <div className="panel">
          <EmptyState
            icon={RefreshCw}
            title="Cargando reglas"
            description="Consultando la configuración real de la API."
          />
        </div>
      </div>
    )
  }

  if (rulesQuery.isError) {
    return (
      <div className="page-stack">
        <PageHeader title="Reglas de detección" description="Indicadores del motor heurístico." />
        <div className="panel">
          <EmptyState
            icon={ShieldX}
            title="No se pudieron cargar las reglas"
            description={rulesQuery.error.message}
            action={
              <Button variant="secondary" size="sm" onClick={() => void rulesQuery.refetch()}>
                <RefreshCw size={15} aria-hidden="true" />
                Reintentar
              </Button>
            }
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Reglas de detección"
        description="Indicadores reales que el motor combina para calcular la puntuación de riesgo."
        actions={
          <Link to="/events" className="text-link">
            <ShieldAlert size={16} aria-hidden="true" />
            Ver historial de eventos
          </Link>
        }
      />

      <div className="metric-strip">
        <div>
          <span className="metric-strip__label">Reglas activas</span>
          <strong>
            {enabledCount}<span className="metric-strip__suffix"> / {rules.length}</span>
          </strong>
        </div>
        <div>
          <span className="metric-strip__label">Puntos activos</span>
          <strong>
            {activePoints}<span className="metric-strip__suffix"> / {totalPoints}</span>
          </strong>
        </div>
        <div>
          <span className="metric-strip__label">Umbral de advertencia</span>
          <strong>{bands.medium}<span className="metric-strip__suffix"> pts</span></strong>
        </div>
        <div>
          <span className="metric-strip__label">Umbral de bloqueo</span>
          <strong>{bands.high}<span className="metric-strip__suffix"> pts</span></strong>
        </div>
      </div>

      <div className="rules-layout">
        <section className="rules-main">
          <div className="rules-toolbar">
            <label className="search-field">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Buscar reglas</span>
              <input
                type="search"
                placeholder="Buscar por ID, nombre o descripción…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <SegmentedControl
              label="Filtrar reglas por estado"
              size="sm"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Todas' },
                { value: 'enabled', label: 'Activas' },
                { value: 'disabled', label: 'Pausadas' },
              ]}
            />
          </div>

          {filteredRules.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={ListFilter}
                title="No hay reglas que coincidan"
                description="Cambia el texto de búsqueda o el filtro de estado para ver otros indicadores."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearch('')
                      setFilter('all')
                    }}
                  >
                    Mostrar todas
                  </Button>
                }
              />
            </div>
          ) : (
            categoryOrder.map((category) => {
              const categoryRules = filteredRules.filter(
                (rule) => ruleCategory(rule.code) === category
              )
              if (categoryRules.length === 0) return null
              const Icon = categoryIcons[category]
              return (
                <section className="rule-group" key={category}>
                  <div className="rule-group__heading">
                    <span className="rule-group__icon">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <div>
                      <h2>{categoryLabels[category]}</h2>
                      <p>{categoryDescriptions[category]}</p>
                    </div>
                    <span className="rule-group__count">{categoryRules.length} reglas</span>
                  </div>

                  <div className="rule-list">
                    {categoryRules.map((rule) => (
                      <article
                        className={cx(
                          'rule-row',
                          !rule.enabled && 'is-paused',
                          highlight === rule.code && 'is-highlighted'
                        )}
                        key={rule.code}
                        id={`rule-${rule.code}`}
                      >
                        <span className="rule-row__id">{rule.code}</span>
                        <div className="rule-row__copy">
                          <div className="rule-row__title-line">
                            <h3>{rule.name}</h3>
                            {!rule.enabled ? (
                              <span className="paused-tag">Pausada</span>
                            ) : null}
                          </div>
                          <p>{rule.description}</p>
                          <p className="rule-row__detail">{ruleDetail(rule)}</p>
                        </div>
                        <div className="rule-row__score">
                          <span className="rule-row__score-value">+{rule.weight}</span>
                          <span className="rule-row__score-label">puntos</span>
                        </div>
                        <Switch
                          checked={rule.enabled}
                          onChange={() => handleToggle(rule)}
                          label={`${rule.enabled ? 'Pausar' : 'Activar'} ${rule.code}`}
                          disabled={patchRule.isPending}
                        />
                      </article>
                    ))}
                  </div>
                </section>
              )
            })
          )}
        </section>

        <aside className="rules-aside">
          <section className="panel score-guide">
            <div className="panel-heading">
              <div>
                <h2 className="panel-title">Cómo se calcula el riesgo</h2>
                <p className="panel-subtitle">
                  Cada indicador activo suma puntos. La suma determina el nivel.
                </p>
              </div>
            </div>

            <div className="score-guide__bands">
              <div className="score-guide__band is-safe">
                <span className="score-guide__range">1–{bands.medium - 1}</span>
                <div>
                  <strong>Riesgo bajo</strong>
                  <p>El sitio se permite. Se mantiene la vigilancia.</p>
                </div>
                <ShieldCheck size={18} aria-hidden="true" />
              </div>
              <div className="score-guide__band is-medium">
                <span className="score-guide__range">{bands.medium}–{bands.high - 1}</span>
                <div>
                  <strong>Riesgo medio</strong>
                  <p>Se muestra una advertencia antes de continuar.</p>
                </div>
                <ShieldAlert size={18} aria-hidden="true" />
              </div>
              <div className="score-guide__band is-high">
                <span className="score-guide__range">≥ {bands.high}</span>
                <div>
                  <strong>Riesgo alto</strong>
                  <p>Se bloquea la carga del sitio.</p>
                </div>
                <ShieldAlert size={18} aria-hidden="true" />
              </div>
            </div>

            <div className="score-guide__actions">
              <Link to="/events" className="text-link">
                Consultar eventos reales
              </Link>
            </div>
          </section>

          <section className="panel rules-note">
            <h2 className="panel-title">Configuración real</h2>
            <p>
              Los pesos y umbrales provienen de la API. Los cambios se guardan en la base de datos
              y la extensión los recibe en la siguiente sincronización.
            </p>
            <p>
              La puntuación máxima es 16 y las condiciones críticas pueden elevar el resultado a
              riesgo crítico con bloqueo.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
