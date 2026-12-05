import { useState } from 'react'
import {
  BarChart3,
  Bell,
  CheckCircle2,
  Globe2,
  LockKeyhole,
  MonitorSmartphone,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  ShieldX,
  SlidersHorizontal,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  useConfiguration,
  usePatchSettings,
  useResetSettings,
  useSettings,
} from '../api/hooks'
import { useToast } from '../context/useToast'
import type { Sensitivity } from '../types'
import { PageHeader } from '../components/layout/PageHeader'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { Switch } from '../components/ui/Switch'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { SettingRow } from '../components/settings/SettingRow'
import { DomainListEditor } from '../components/settings/DomainListEditor'
import { cx } from '../lib/cx'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const sensitivityCopy: Record<Sensitivity, string> = {
  low: 'Solo se advierte ante señales más fuertes. Menos interrupciones, menor cobertura.',
  balanced:
    'Equilibrio entre protección y fricción. Es el nivel recomendado para la mayoría de equipos.',
  high: 'Se muestran advertencias ante señales más débiles. Mayor protección y más interrupciones.',
}

const sensitivityLabel: Record<Sensitivity, string> = {
  low: 'Baja',
  balanced: 'Equilibrada',
  high: 'Alta',
}

interface Preferences {
  alertMedium: boolean
  autoBlockHigh: boolean
  desktopNotifications: boolean
  analyzeNewTabs: boolean
  showToolbarBadge: boolean
  localStats: boolean
}

const defaultPreferences: Preferences = {
  alertMedium: true,
  autoBlockHigh: true,
  desktopNotifications: false,
  analyzeNewTabs: true,
  showToolbarBadge: true,
  localStats: true,
}

function readPreferences(value: Record<string, unknown> | undefined): Preferences {
  return {
    alertMedium: typeof value?.alertMedium === 'boolean' ? value.alertMedium : defaultPreferences.alertMedium,
    autoBlockHigh: typeof value?.autoBlockHigh === 'boolean' ? value.autoBlockHigh : defaultPreferences.autoBlockHigh,
    desktopNotifications:
      typeof value?.desktopNotifications === 'boolean'
        ? value.desktopNotifications
        : defaultPreferences.desktopNotifications,
    analyzeNewTabs:
      typeof value?.analyzeNewTabs === 'boolean'
        ? value.analyzeNewTabs
        : defaultPreferences.analyzeNewTabs,
    showToolbarBadge:
      typeof value?.showToolbarBadge === 'boolean'
        ? value.showToolbarBadge
        : defaultPreferences.showToolbarBadge,
    localStats: typeof value?.localStats === 'boolean' ? value.localStats : defaultPreferences.localStats,
  }
}

export function SettingsPage() {
  useDocumentTitle('WebGuard · Configuración')
  const settingsQuery = useSettings()
  const configurationQuery = useConfiguration()
  const patchSettings = usePatchSettings()
  const resetSettings = useResetSettings()
  const { pushToast } = useToast()
  const [resetOpen, setResetOpen] = useState(false)

  if (settingsQuery.isPending || configurationQuery.isPending) {
    return (
      <div className="page-stack">
        <PageHeader title="Configuración" description="Ajusta cómo se comporta WebGuard en este navegador." />
        <div className="panel">
          <EmptyState
            icon={RefreshCw}
            title="Cargando configuración"
            description="Consultando los ajustes reales de la API."
          />
        </div>
      </div>
    )
  }

  if (settingsQuery.isError || configurationQuery.isError) {
    return (
      <div className="page-stack">
        <PageHeader title="Configuración" description="Ajusta cómo se comporta WebGuard en este navegador." />
        <div className="panel">
          <EmptyState
            icon={ShieldX}
            title="No se pudo cargar la configuración"
            description={settingsQuery.error?.message ?? configurationQuery.error?.message ?? 'Revisa que la API esté disponible.'}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void settingsQuery.refetch()
                  void configurationQuery.refetch()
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

  const settings = settingsQuery.data
  const configuration = configurationQuery.data
  const preferences = readPreferences(settings.preferences)
  const allowlist = configuration.allowlist
  const blocklist = configuration.blocklist

  const updateProtection = (checked: boolean) => {
    patchSettings.mutate(
      { protectionEnabled: checked },
      {
        onSuccess: () => {
          pushToast({
            title: checked ? 'Protección activada' : 'Protección pausada',
            description: checked
              ? 'WebGuard volverá a analizar la navegación.'
              : 'La navegación continuará sin análisis hasta que la reactives.',
            tone: checked ? 'success' : 'warning',
          })
        },
        onError: (error) => {
          pushToast({ title: 'No se pudo actualizar la protección', description: error.message, tone: 'error' })
        },
      }
    )
  }

  const updateSensitivity = (sensitivity: Sensitivity) => {
    patchSettings.mutate(
      { sensitivity },
      {
        onSuccess: () => {
          pushToast({
            title: 'Sensibilidad actualizada',
            description: `El nivel ${sensitivityLabel[sensitivity].toLowerCase()} se guardó en la API.`,
            tone: 'success',
          })
        },
        onError: (error) => {
          pushToast({ title: 'No se pudo actualizar la sensibilidad', description: error.message, tone: 'error' })
        },
      }
    )
  }

  const updatePreference = (key: keyof Preferences, value: boolean) => {
    patchSettings.mutate(
      { preferences: { ...settings.preferences, [key]: value } },
      {
        onError: (error) => {
          pushToast({ title: 'No se pudo guardar la preferencia', description: error.message, tone: 'error' })
        },
      }
    )
  }

  const confirmReset = () => {
    resetSettings.mutate(undefined, {
      onSuccess: () => {
        setResetOpen(false)
        pushToast({
          title: 'Configuración restablecida',
          description: 'La protección, la sensibilidad y las preferencias volvieron a sus valores iniciales.',
          tone: 'info',
        })
      },
      onError: (error) => {
        pushToast({ title: 'No se pudo restablecer', description: error.message, tone: 'error' })
      },
    })
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Configuración"
        description="Ajusta cómo se comporta WebGuard en este navegador."
        actions={
          <span className="saved-badge">
            <CheckCircle2 size={15} aria-hidden="true" />
            Guardado en la API
          </span>
        }
      />

      <div className="settings-layout">
        <div className="settings-main">
          <section className="settings-card">
            <div className="settings-card__head">
              <span className="settings-card__icon">
                <Shield size={20} aria-hidden="true" />
              </span>
              <div className="settings-card__copy">
                <h2>Protección</h2>
                <p>Controla el análisis de navegación y el nivel de sensibilidad.</p>
              </div>
              <div className="settings-card__switch">
                <span className={cx('settings-state', settings.protectionEnabled ? 'is-on' : 'is-off')}>
                  {settings.protectionEnabled ? 'Activa' : 'Pausada'}
                </span>
                <Switch
                  checked={settings.protectionEnabled}
                  onChange={updateProtection}
                  label="Activar o pausar la protección"
                  disabled={patchSettings.isPending}
                />
              </div>
            </div>

            {!settings.protectionEnabled ? (
              <div className="settings-notice">
                <ShieldCheck size={16} aria-hidden="true" />
                <p>
                  La protección está pausada. Los sitios no se analizan y no se muestran pantallas
                  de advertencia ni de bloqueo.
                </p>
              </div>
            ) : null}

            <div className="sensitivity">
              <div className="sensitivity__head">
                <div>
                  <h3>Nivel de sensibilidad</h3>
                  <p aria-live="polite">{sensitivityCopy[settings.sensitivity]}</p>
                </div>
              </div>
              <SegmentedControl
                className="sensitivity__control"
                label="Nivel de sensibilidad"
                value={settings.sensitivity}
                onChange={updateSensitivity}
                options={[
                  { value: 'low', label: 'Baja' },
                  { value: 'balanced', label: 'Equilibrada' },
                  { value: 'high', label: 'Alta' },
                ]}
              />
              <div className="sensitivity__scale" aria-hidden="true">
                <span className={cx('is-low', settings.sensitivity === 'low' && 'is-active')} />
                <span
                  className={cx('is-balanced', settings.sensitivity === 'balanced' && 'is-active')}
                />
                <span className={cx('is-high', settings.sensitivity === 'high' && 'is-active')} />
              </div>
              <div className="sensitivity__labels" aria-hidden="true">
                <span className={cx(settings.sensitivity === 'low' && 'is-active')}>
                  Baja · menos avisos
                </span>
                <span className={cx(settings.sensitivity === 'balanced' && 'is-active')}>
                  Equilibrada · recomendada
                </span>
                <span className={cx(settings.sensitivity === 'high' && 'is-active')}>
                  Alta · más protección
                </span>
              </div>
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card__head settings-card__head--compact">
              <span className="settings-card__icon">
                <Bell size={20} aria-hidden="true" />
              </span>
              <div className="settings-card__copy">
                <h2>Alertas</h2>
                <p>Define cuándo quieres recibir avisos durante la navegación.</p>
              </div>
            </div>

            <div className="settings-rows">
              <SettingRow
                title="Advertir en riesgo medio"
                description="Muestra la pantalla de advertencia antes de permitir el acceso."
                checked={preferences.alertMedium}
                onChange={(checked) => updatePreference('alertMedium', checked)}
                label="Advertir en riesgo medio"
                icon={<SlidersHorizontal size={17} aria-hidden="true" />}
              />
              <SettingRow
                title="Bloquear automáticamente el riesgo alto"
                description="Impide la carga de sitios que superan el umbral de riesgo alto."
                checked={preferences.autoBlockHigh}
                onChange={(checked) => updatePreference('autoBlockHigh', checked)}
                label="Bloquear automáticamente el riesgo alto"
                icon={<LockKeyhole size={17} aria-hidden="true" />}
              />
              <SettingRow
                title="Notificaciones de escritorio"
                description="Envía un aviso fuera del navegador cuando se detecta una amenaza."
                checked={preferences.desktopNotifications}
                onChange={(checked) => updatePreference('desktopNotifications', checked)}
                label="Notificaciones de escritorio"
                icon={<MonitorSmartphone size={17} aria-hidden="true" />}
              />
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card__head settings-card__head--compact">
              <span className="settings-card__icon">
                <Globe2 size={20} aria-hidden="true" />
              </span>
              <div className="settings-card__copy">
                <h2>Navegación y datos</h2>
                <p>Preferencias generales del comportamiento de WebGuard.</p>
              </div>
            </div>

            <div className="settings-rows">
              <SettingRow
                title="Analizar pestañas nuevas"
                description="Inicia el análisis al abrir una pestaña en un dominio nuevo."
                checked={preferences.analyzeNewTabs}
                onChange={(checked) => updatePreference('analyzeNewTabs', checked)}
                label="Analizar pestañas nuevas"
                icon={<Globe2 size={17} aria-hidden="true" />}
              />
              <SettingRow
                title="Mostrar estado en la barra del navegador"
                description="Mantén visible el icono de WebGuard y el nivel de riesgo de la pestaña."
                checked={preferences.showToolbarBadge}
                onChange={(checked) => updatePreference('showToolbarBadge', checked)}
                label="Mostrar estado en la barra del navegador"
                icon={<ShieldCheck size={17} aria-hidden="true" />}
              />
              <SettingRow
                title="Guardar estadísticas locales"
                description="Conserva los contadores y el historial solo en este navegador."
                checked={preferences.localStats}
                onChange={(checked) => updatePreference('localStats', checked)}
                label="Guardar estadísticas locales"
                icon={<BarChart3 size={17} aria-hidden="true" />}
              />
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card__head settings-card__head--compact">
              <span className="settings-card__icon">
                <Globe2 size={20} aria-hidden="true" />
              </span>
              <div className="settings-card__copy">
                <h2>Listas de dominios</h2>
                <p>Excepciones persistentes para permitir o bloquear sitios conocidos.</p>
              </div>
            </div>

            <div className="settings-lists">
              <DomainListEditor
                kind="allowlist"
                title="Dominios permitidos"
                description="Sitios que se consideran de confianza."
                placeholder="ejemplo: intranet.empresa.cl"
              />
              <DomainListEditor
                kind="blocklist"
                title="Dominios bloqueados"
                description="Sitios que se bloquean sin analizar."
                placeholder="ejemplo: acceso-verificacion.xyz"
              />
            </div>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="panel settings-summary">
            <div className="panel-heading">
              <div>
                <h2 className="panel-title">Estado actual</h2>
                <p className="panel-subtitle">Resumen de la configuración real.</p>
              </div>
            </div>

            <dl className="summary-list">
              <div>
                <dt>Protección</dt>
                <dd className={settings.protectionEnabled ? 'is-safe-text' : 'is-medium-text'}>
                  {settings.protectionEnabled ? 'Activa' : 'Pausada'}
                </dd>
              </div>
              <div>
                <dt>Sensibilidad</dt>
                <dd>{sensitivityLabel[settings.sensitivity]}</dd>
              </div>
              <div>
                <dt>Alertas de riesgo medio</dt>
                <dd>{preferences.alertMedium ? 'Activadas' : 'Desactivadas'}</dd>
              </div>
              <div>
                <dt>Bloqueo automático</dt>
                <dd>{preferences.autoBlockHigh ? 'Activado' : 'Desactivado'}</dd>
              </div>
              <div>
                <dt>Dominios permitidos</dt>
                <dd>{allowlist.length}</dd>
              </div>
              <div>
                <dt>Dominios bloqueados</dt>
                <dd>{blocklist.length}</dd>
              </div>
            </dl>

            <div className="settings-summary__note">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Los cambios se guardan en la API.</span>
            </div>
          </section>

          <section className="panel demo-reset">
            <h2 className="panel-title">Configuración inicial</h2>
            <p>
              Restablece la protección, la sensibilidad y las preferencias a sus valores iniciales.
              Los eventos y las listas de dominios no se modifican.
            </p>
            <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)}>
              <RotateCcw size={14} aria-hidden="true" />
              Restablecer configuración
            </Button>
          </section>
        </aside>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Restablecer configuración"
        description="Esta acción devuelve la configuración a los valores iniciales del MVP."
        tone="danger"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmReset} disabled={resetSettings.isPending}>
              Restablecer
            </Button>
          </>
        }
      >
        <p className="modal-note">
          Se restablecerán la protección, el nivel de sensibilidad y las preferencias de alertas.
          Los eventos y las listas de dominios permanecen iguales.
        </p>
      </Modal>

      <div className="page-note">
        <Link to="/dashboard" className="text-link">
          Los controles de esta configuración se aplican a la API real de WebGuard.
        </Link>
      </div>
    </div>
  )
}
