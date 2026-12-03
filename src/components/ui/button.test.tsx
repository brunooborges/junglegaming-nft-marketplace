/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from '@/test/contrast'
import { Button } from './button'

const indexCss = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8')

function token(name: string): string {
  const match = new RegExp(`${name}: *(#[0-9a-fA-F]{6})`).exec(indexCss)
  if (match?.[1] === undefined) throw new Error(`token ${name} missing from index.css`)
  return match[1]
}

const AA_TEXT = 4.5

describe('Button', () => {
  it('renders ink text on the filled primary variant', () => {
    render(<Button>Comprar</Button>)

    expect(screen.getByRole('button', { name: 'Comprar' })).toHaveClass(
      'bg-primary',
      'text-primary-foreground',
    )
  })

  it('renders ink text on every filled variant', () => {
    render(
      <>
        <Button variant="secondary">Secundário</Button>
        <Button variant="destructive">Remover</Button>
      </>,
    )

    expect(screen.getByRole('button', { name: 'Secundário' })).toHaveClass(
      'text-secondary-foreground',
    )
    expect(screen.getByRole('button', { name: 'Remover' })).toHaveClass('text-primary-foreground')
  })

  describe('contrast of the ink text on the filled surfaces', () => {
    const ink = token('--color-ink')

    it.each([
      ['primary', token('--primary')],
      ['secondary', token('--secondary')],
      ['destructive', token('--destructive')],
      ['primary gradient end used by the cart buttons', '#b37643'],
    ])('is at least 4.5:1 on %s', (_label, background) => {
      expect(contrastRatio(ink, background)).toBeGreaterThanOrEqual(AA_TEXT)
    })

    it('maps primary-foreground and secondary-foreground to the ink color', () => {
      expect(indexCss).toMatch(/--primary-foreground:\s*var\(--color-ink\)/)
      expect(indexCss).toMatch(/--secondary-foreground:\s*var\(--color-ink\)/)
    })
  })
})
