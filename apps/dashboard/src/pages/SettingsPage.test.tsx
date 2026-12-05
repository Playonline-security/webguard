import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../context/ToastContext'
import { SettingsPage } from './SettingsPage'
import {
  useConfiguration,
  useCreateDomain,
  useDeleteDomain,
  useDomains,
  usePatchSettings,
  useResetSettings,
  useSettings,
} from '../api/hooks'

vi.mock('../api/hooks', () => ({
  useSettings: vi.fn(),
  useConfiguration: vi.fn(),
  usePatchSettings: vi.fn(),
  useResetSettings: vi.fn(),
  useDomains: vi.fn(),
  useCreateDomain: vi.fn(),
  useDeleteDomain: vi.fn(),
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>
    </MemoryRouter>
  )
}

describe('SettingsPage', () => {
  const mutate = vi.fn()

  beforeEach(() => {
    vi.mocked(useSettings).mockReturnValue({
      data: {
        protectionEnabled: true,
        sensitivity: 'balanced',
        preferences: { alertMedium: true },
        version: 1,
        updatedAt: new Date().toISOString(),
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never)
    vi.mocked(useConfiguration).mockReturnValue({
      data: {
        protectionEnabled: true,
        sensitivity: 'balanced',
        preferences: {},
        version: 1,
        rules: [],
        allowlist: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            domain: 'example.com',
            listType: 'allowlist',
            includeSubdomains: true,
            createdAt: new Date().toISOString(),
          },
        ],
        blocklist: [],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never)
    vi.mocked(usePatchSettings).mockReturnValue({
      mutate,
      isPending: false,
    } as never)
    vi.mocked(useResetSettings).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(useDomains).mockImplementation(
      (listType) =>
        ({
          data:
            listType === 'allowlist'
              ? [
                  {
                    id: '22222222-2222-4222-8222-222222222222',
                    domain: 'example.com',
                    listType: 'allowlist',
                    includeSubdomains: true,
                    createdAt: new Date().toISOString(),
                  },
                ]
              : [],
          isPending: false,
          isError: false,
        }) as never
    )
    vi.mocked(useCreateDomain).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(useDeleteDomain).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    mutate.mockReset()
  })

  it('muestra configuracion y listas persistentes', () => {
    renderPage()

    expect(screen.getByText('Configuración')).toBeInTheDocument()
    expect(screen.getByText('example.com')).toBeInTheDocument()
    expect(screen.getByText('Guardado en la API')).toBeInTheDocument()
  })

  it('actualiza la sensibilidad mediante la API', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Alta' }))

    expect(mutate).toHaveBeenCalledWith(
      { sensitivity: 'high' },
      expect.any(Object)
    )
  })
})
