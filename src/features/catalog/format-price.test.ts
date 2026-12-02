import { describe, expect, it } from 'vitest'
import { formatPrice } from './format-price'

describe('formatPrice', () => {
  it('shows at least two decimals and the currency', () => {
    expect(formatPrice('1.5')).toBe('1.50 ETH')
    expect(formatPrice('0.02')).toBe('0.02 ETH')
    expect(formatPrice('12')).toBe('12.00 ETH')
  })

  it('keeps up to six decimals without float drift', () => {
    expect(formatPrice('0.123456')).toBe('0.123456 ETH')
    expect(formatPrice('0.1')).toBe('0.10 ETH')
  })
})
