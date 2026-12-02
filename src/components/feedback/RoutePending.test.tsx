import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RoutePending } from './RoutePending'

describe('RoutePending', () => {
  it('announces loading politely and renders skeleton blocks', () => {
    const { container } = render(<RoutePending />)

    const status = screen.getByRole('status', { name: 'Carregando' })
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
  })
})
