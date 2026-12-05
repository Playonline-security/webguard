import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { makeEvent } from '../../test/fixtures'
import { RecentEvents } from './RecentEvents'

describe('RecentEvents', () => {
  it('muestra eventos reales con su riesgo y resultado', () => {
    render(
      <MemoryRouter>
        <RecentEvents events={[makeEvent()]} />
      </MemoryRouter>
    )

    expect(screen.getByText('warn.test')).toBeInTheDocument()
    expect(screen.getByText('Medio')).toBeInTheDocument()
    expect(screen.getByText('Advertencia')).toBeInTheDocument()
  })

  it('muestra un estado vacio sin datos ficticios', () => {
    render(
      <MemoryRouter>
        <RecentEvents events={[]} />
      </MemoryRouter>
    )

    expect(screen.getByText('Todavía no hay eventos')).toBeInTheDocument()
  })
})
