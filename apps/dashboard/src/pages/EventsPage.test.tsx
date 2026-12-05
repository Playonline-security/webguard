import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../context/ToastContext'
import { makeEvent } from '../test/fixtures'
import { EventsPage } from './EventsPage'
import { useEvent, useEvents } from '../api/hooks'
import { api } from '../api/client'

vi.mock('../api/hooks', () => ({
  useEvents: vi.fn(),
  useEvent: vi.fn(),
}))

vi.mock('../api/client', () => ({
  api: {
    exportEvents: vi.fn(),
  },
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/events']}>
      <ToastProvider>
        <EventsPage />
      </ToastProvider>
    </MemoryRouter>
  )
}

describe('EventsPage', () => {
  beforeEach(() => {
    vi.mocked(useEvents).mockReturnValue({
      data: {
        items: [makeEvent()],
        page: 1,
        pageSize: 10,
        total: 1,
        totalPages: 1,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never)
    vi.mocked(useEvent).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
    } as never)
    vi.mocked(api.exportEvents).mockResolvedValue(new Blob(['id'], { type: 'text/csv' }))
  })

  it('renderiza el historial paginado desde la API', () => {
    renderPage()

    expect(screen.getByText('Historial de eventos')).toBeInTheDocument()
    expect(screen.getByText('warn.test')).toBeInTheDocument()
    expect(screen.getByText('http://warn.test:8787/t4')).toBeInTheDocument()
    expect(screen.getByText('eventos registrados')).toBeInTheDocument()
  })

  it('envia el filtro de riesgo a la consulta de servidor', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Medio' }))

    await waitFor(() => {
      const lastCall = vi.mocked(useEvents).mock.calls.at(-1)?.[0]
      expect(lastCall?.riskLevel).toBe('medium')
    })
  })

  it('muestra un estado vacio cuando no hay eventos', () => {
    vi.mocked(useEvents).mockReturnValue({
      data: { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as never)

    renderPage()

    expect(screen.getByText('No encontramos eventos')).toBeInTheDocument()
  })
})
