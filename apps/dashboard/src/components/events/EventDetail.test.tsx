import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { makeEvent } from '../../test/fixtures'
import { EventDetail } from './EventDetail'

describe('EventDetail', () => {
  it('muestra la puntuacion, indicadores y condiciones criticas', () => {
    render(
      <MemoryRouter>
        <EventDetail
          event={makeEvent({
            riskLevel: 'critical',
            score: 3,
            action: 'block',
            userDecision: 'blocked',
            criticalConditions: [
              {
                code: 'CC01',
                name: 'Suplantacion Unicode',
                reason: 'Marca y dominio sospechosos.',
              },
            ],
          })}
          onClose={() => undefined}
        />
      </MemoryRouter>
    )

    expect(screen.getByText('warn.test')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Puntuación del evento' })).toHaveAttribute(
      'aria-valuenow',
      '3'
    )
    expect(screen.getByText('Navegacion sin HTTPS')).toBeInTheDocument()
    expect(screen.getByText('Suplantacion Unicode')).toBeInTheDocument()
    expect(screen.getByText('Bloqueado')).toBeInTheDocument()
    expect(screen.getByText('Google Chrome')).toBeInTheDocument()
    expect(screen.getByText('Permaneció bloqueado')).toBeInTheDocument()
  })
})
