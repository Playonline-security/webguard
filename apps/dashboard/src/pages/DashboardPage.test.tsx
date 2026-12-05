import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../context/ToastContext'
import { makeEvent } from '../test/fixtures'
import { DashboardPage } from './DashboardPage'
import {
  useDashboard,
  usePatchSettings,
  useRules,
  useSettings,
} from '../api/hooks'

vi.mock('../api/hooks', () => ({
  useSettings: vi.fn(),
  useRules: vi.fn(),
  useDashboard: vi.fn(),
  usePatchSettings: vi.fn(),
}))

const dashboardData = {
  period: '7d' as const,
  since: new Date().toISOString(),
  totalAnalyzed: 3,
  allowed: 1,
  warned: 1,
  blocked: 1,
  distinctDomains: 2,
  riskDistribution: { none: 1, low: 0, medium: 1, high: 0, critical: 1 },
  topIndicators: [{ code: 'IND05', count: 2 }],
  recentEvents: [makeEvent()],
  trend: [
    { bucket: '2026-12-01', analyzed: 2, allowed: 1, warned: 1, blocked: 0 },
    { bucket: '2026-12-02', analyzed: 1, allowed: 0, warned: 0, blocked: 1 },
  ],
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <DashboardPage />
      </ToastProvider>
    </MemoryRouter>
  )
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.mocked(useSettings).mockReturnValue({
      data: {
        protectionEnabled: true,
        sensitivity: 'balanced',
        preferences: {},
        version: 1,
        updatedAt: new Date().toISOString(),
      },
      isPending: false,
      isError: false,
    } as never)
    vi.mocked(useRules).mockReturnValue({
      data: [
        {
          code: 'IND05',
          name: 'Navegacion sin HTTPS',
          description: 'HTTP simple',
          enabled: true,
          weight: 1,
          parameters: {},
          updatedAt: new Date().toISOString(),
        },
      ],
      isPending: false,
      isError: false,
    } as never)
    vi.mocked(useDashboard).mockReturnValue({
      data: dashboardData,
      isPending: false,
      isError: false,
      isFetching: false,
      isStale: false,
    } as never)
    vi.mocked(usePatchSettings).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
  })

  it('renderiza metricas reales de la API', () => {
    renderPage()

    expect(screen.getByText('Resumen de protección')).toBeInTheDocument()
    expect(screen.getAllByText('Navegaciones analizadas').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Amenazas detectadas').length).toBeGreaterThan(0)
    expect(screen.getByText('Dominios únicos')).toBeInTheDocument()
    expect(screen.getByText('warn.test')).toBeInTheDocument()
    expect(screen.getByText('Navegacion sin HTTPS')).toBeInTheDocument()
  })

  it('muestra error real cuando la API no responde', () => {
    vi.mocked(useSettings).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('API caida'),
      refetch: vi.fn(),
    } as never)
    vi.mocked(useRules).mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never)

    renderPage()

    expect(screen.getByText('No se pudo cargar la configuración')).toBeInTheDocument()
    expect(screen.getByText('API caida')).toBeInTheDocument()
  })
})
