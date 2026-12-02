import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ComingSoon } from './ComingSoon'

describe('ComingSoon', () => {
  it('renders non-interactive text with a tooltip and a screen-reader suffix', () => {
    render(<ComingSoon>Criadores</ComingSoon>)

    const item = screen.getByTitle('Em breve')
    expect(item).toHaveTextContent('Criadores (em breve)')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('hides the suffix visually but keeps it in the accessibility tree', () => {
    render(<ComingSoon>Aprenda</ComingSoon>)

    const suffix = screen.getByText('(em breve)')
    expect(suffix).toHaveClass('sr-only')
  })

  it('marks the item with a data attribute so the visual cue can be asserted in e2e', () => {
    render(<ComingSoon className="extra">Aprenda</ComingSoon>)

    const item = screen.getByTitle('Em breve')
    expect(item).toHaveAttribute('data-coming-soon')
    expect(item).toHaveClass('extra')
  })
})
