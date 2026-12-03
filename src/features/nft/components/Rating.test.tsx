import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Rating } from './Rating'

describe('Rating', () => {
  it('exposes the pill as a labelled image so its aria-label is allowed', () => {
    render(<Rating rating={{ average: 4.8, count: 19 }} variant="pill" />)

    const pill = screen.getByRole('img', { name: /^Nota 4\.8 de 5, 19 / })

    expect(pill.tagName).toBe('P')
  })

  it('shows a plain message when there are no ratings', () => {
    render(<Rating rating={{ average: 0, count: 0 }} variant="pill" />)

    expect(screen.getByText('Sem avaliações ainda')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
