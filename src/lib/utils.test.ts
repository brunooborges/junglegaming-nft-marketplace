import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it.each(['display', 'heading', 'body-lg', 'body', 'caption', 'tiny'])(
    'treats the theme font size text-%s as a size, so it never drops the text colour',
    (size) => {
      const merged = cn('bg-primary text-primary-foreground', `text-${size} font-bold`)

      expect(merged.split(' ')).toEqual(
        expect.arrayContaining(['text-primary-foreground', `text-${size}`]),
      )
    },
  )

  it('still lets a later text colour win over an earlier one', () => {
    expect(cn('text-primary-foreground', 'text-text-primary')).toBe('text-text-primary')
  })

  it('still lets a later font size win over an earlier one', () => {
    expect(cn('text-body', 'text-caption')).toBe('text-caption')
  })
})
