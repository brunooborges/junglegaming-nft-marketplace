import { describe, expect, it } from 'vitest'
import { floorToDecimals } from './money-round'
import { normalizeText } from './text'
import { parse, toDecimalString } from '@/lib/money'

describe('normalizeText', () => {
  it('lowercases and strips accents', () => {
    expect(normalizeText('Fotografia ÁÉÍÕÜ Ção')).toBe('fotografia aeiou cao')
  })

  it('keeps emoji and digits untouched', () => {
    expect(normalizeText('Arte 3D 😀')).toBe('arte 3d 😀')
  })
})

describe('floorToDecimals', () => {
  it('truncates to four decimals', () => {
    expect(toDecimalString(floorToDecimals(parse('1.23456789'), 4))).toBe('1.2345')
  })

  it('keeps values that already fit', () => {
    expect(toDecimalString(floorToDecimals(parse('0.02'), 4))).toBe('0.02')
  })
})
