import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../context/ToastContext'
import { RulesPage } from './RulesPage'
import { usePatchRule, useRules, useSettings } from '../api/hooks'

vi.mock('../api/hooks', () => ({
  useRules: vi.fn(),
  useSettings: vi.fn(),
  usePatchRule: vi.fn(),
}))

const rule = {
  code: 'IND05',
  name: 'Navegacion sin HTTPS',
  description: 'La URL usa HTTP simple.',
  enabled: true,
  weight: 1,
  parameters: {},
  updatedAt: new Date().toISOString(),
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <RulesPage />
      </ToastProvider>
    </MemoryRouter>
  )
}

describe('RulesPage', () => {
  const mutate = vi.fn()

  beforeEach(() => {
    vi.mocked(useRules).mockReturnValue({
      data: [rule],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never)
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
    vi.mocked(usePatchRule).mockReturnValue({
      mutate,
      isPending: false,
    } as never)
    mutate.mockReset()
  })

  it('muestra reglas y umbrales reales', () => {
    renderPage()

    expect(screen.getByText('Navegacion sin HTTPS')).toBeInTheDocument()
    expect(screen.getByText('Umbral de advertencia')).toBeInTheDocument()
    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
  })

  it('pausa una regla mediante la API', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('switch', { name: 'Pausar IND05' }))

    expect(mutate).toHaveBeenCalledWith(
      { code: 'IND05', enabled: false },
      expect.any(Object)
    )
  })
})
