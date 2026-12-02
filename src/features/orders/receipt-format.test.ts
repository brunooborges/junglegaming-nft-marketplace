import { describe, expect, it } from 'vitest'
import { formatReceiptDate, shortHash } from './receipt-format'

describe('shortHash', () => {
  it('keeps the head and the tail of the transaction hash', () => {
    const hash = '0xabb9c8ff9f82161d4bb79bdfffd9a60a9b94c46cc288311fe6845bfc4d966430'
    expect(shortHash(hash)).toBe('0xabb9c8…6430')
  })
})

describe('formatReceiptDate', () => {
  it('formats as "29 Jul, 2026" in UTC regardless of the local time zone', () => {
    expect(formatReceiptDate('2026-07-29T23:30:00.000Z')).toBe('29 Jul, 2026')
    expect(formatReceiptDate('2026-01-05T00:00:00.000Z')).toBe('05 Jan, 2026')
  })
})
