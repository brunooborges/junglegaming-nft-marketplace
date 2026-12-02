import { describe, expect, it } from 'vitest'
import {
  ChainMismatchDetailsSchema,
  CouponMinSubtotalDetailsSchema,
  QuantityExceedsAvailableDetailsSchema,
  parseErrorDetails,
} from './index'

describe('typed error details (docs/contracts.md §2)', () => {
  it('parses QUANTITY_EXCEEDS_AVAILABLE details', () => {
    const details = { available: 2, maxPerOrder: 5, inCart: 1 }

    expect(parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', details)).toEqual(details)
    expect(QuantityExceedsAvailableDetailsSchema.safeParse(details).success).toBe(true)
  })

  it('parses CHAIN_MISMATCH details', () => {
    const details = { network: 'ethereum', walletNetwork: 'solana', itemIds: ['ci_1'] }

    expect(parseErrorDetails('CHAIN_MISMATCH', details)).toEqual(details)
    expect(ChainMismatchDetailsSchema.safeParse({ ...details, network: 'x' }).success).toBe(false)
  })

  it('parses COUPON_MIN_SUBTOTAL details', () => {
    expect(parseErrorDetails('COUPON_MIN_SUBTOTAL', { minSubtotal: '1.0' })).toEqual({
      minSubtotal: '1.0',
    })
    expect(CouponMinSubtotalDetailsSchema.safeParse({ minSubtotal: 1 }).success).toBe(false)
  })

  it('parses QUOTE_NOT_PURCHASABLE issues', () => {
    const issue = { code: 'EMPTY_CART', severity: 'blocking', itemId: null, message: 'x' }

    expect(parseErrorDetails('QUOTE_NOT_PURCHASABLE', { issues: [issue] })?.issues).toHaveLength(1)
  })

  it('returns null when details are absent, malformed or for the wrong shape', () => {
    expect(parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', undefined)).toBeNull()
    expect(parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', null)).toBeNull()
    expect(parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', { available: '2' })).toBeNull()
    expect(parseErrorDetails('CHAIN_MISMATCH', { minSubtotal: '1' })).toBeNull()
    expect(parseErrorDetails('QUOTE_STALE', { quote: {}, changes: [] })).toBeNull()
  })

  it('narrows the result type by code', () => {
    const details = parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', {
      available: 0,
      maxPerOrder: 1,
      inCart: 0,
    })

    expect(details?.maxPerOrder).toBe(1)
  })
})
