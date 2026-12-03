import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ComingSoon } from './ComingSoon'

describe('ComingSoon', () => {
  it('renders non-interactive text with no tooltip and no extra announcement', () => {
    const { container } = render(<ComingSoon>Criadores</ComingSoon>)

    const item = screen.getByText('Criadores')
    expect(item).toHaveTextContent(/^Criadores$/)
    expect(item).not.toHaveAttribute('title')
    expect(container.querySelector('.sr-only')).toBeNull()
    expect(screen.queryByText(/em breve/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('looks inert: default cursor and reduced opacity', () => {
    render(<ComingSoon>Aprenda</ComingSoon>)

    const item = screen.getByText('Aprenda')
    expect(item).toHaveClass('cursor-default', 'opacity-75')
  })

  it('marks the item with a data attribute so the visual cue can be asserted in e2e', () => {
    render(<ComingSoon className="extra">Aprenda</ComingSoon>)

    const item = screen.getByText('Aprenda')
    expect(item).toHaveAttribute('data-coming-soon')
    expect(item).toHaveClass('extra')
  })
})
