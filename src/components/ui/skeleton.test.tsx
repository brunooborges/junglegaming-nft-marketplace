/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Skeleton } from './skeleton'

// Vitest runs with `css: false`, so read the stylesheet from disk instead of importing it.
const indexCss = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8')

describe('Skeleton', () => {
  it('is hidden from assistive technology', () => {
    render(<Skeleton data-testid="sk" />)

    expect(screen.getByTestId('sk')).toHaveAttribute('aria-hidden', 'true')
  })

  it('uses the shimmer class and merges custom classes', () => {
    render(<Skeleton data-testid="sk" className="h-4 w-20" />)

    const el = screen.getByTestId('sk')
    expect(el).toHaveClass('skeleton-shimmer', 'h-4', 'w-20')
    expect(el).not.toHaveClass('animate-pulse')
  })

  describe('stylesheet', () => {
    it('animates the shimmer by default', () => {
      expect(indexCss).toMatch(/\.skeleton-shimmer\s*{[^}]*animation:[^;}]*shimmer/)
      expect(indexCss).toMatch(/@keyframes shimmer/)
    })

    it('turns the shimmer off under prefers-reduced-motion', () => {
      const reduced =
        /@media \(prefers-reduced-motion: reduce\)\s*{[\s\S]*?\.skeleton-shimmer\s*{[^}]*animation:\s*none/
      expect(indexCss).toMatch(reduced)
    })
  })
})
