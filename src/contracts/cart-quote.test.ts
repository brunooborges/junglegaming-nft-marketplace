import { describe, expect, it } from 'vitest'
import {
  AddCartItemRequestSchema,
  ApplyCouponRequestSchema,
  CartSchema,
  MergeResultSchema,
  QuoteChangeSchema,
  QuoteRequestSchema,
  QuoteSchema,
  UpdateCartItemRequestSchema,
} from './index'

const image = { src: '/images/nfts/nft_001.webp', alt: 'Macaco', width: 640, height: 640 }

const cartItem = {
  id: 'ci_1',
  nftId: 'nft_007',
  editionId: 'nft_007-1of50',
  quantity: 2,
  nft: { name: 'Sete', image, chain: 'ethereum', collectionName: 'Arte digital', version: 3 },
  edition: { label: '1/50', maxPerOrder: 10 },
  unitPrice: '0.1',
  priceAtAdd: '0.1',
  available: 20,
  lockedByOrderId: null,
  issues: [],
  addedAt: '2026-06-01T12:00:00.000Z',
}

const cart = {
  id: 'cart_1',
  owner: { type: 'guest', id: 'guest-uuid' },
  items: [cartItem],
  couponCode: null,
  itemCount: 2,
  version: 4,
  updatedAt: '2026-06-01T12:00:00.000Z',
}

const line = {
  itemId: 'ci_1',
  nftId: 'nft_007',
  editionId: 'nft_007-1of50',
  nftVersion: 3,
  name: 'Sete',
  editionLabel: '1/50',
  image,
  chain: 'ethereum',
  quantity: 2,
  unitPrice: '0.1',
  lineTotal: '0.2',
  available: 20,
  issues: [],
}

const quote = {
  id: 'qt_1',
  ownerKey: 'user:usr_a',
  cartVersion: 4,
  network: 'ethereum',
  walletId: 'wal_1',
  walletKey: 'wal_1',
  lines: [line],
  subtotal: '0.2',
  discount: '0.02',
  networkFee: '0.0042',
  total: '0.1842',
  coupon: { code: 'KURIO10', status: 'applied', kind: 'percent', value: '10' },
  issues: [],
  isPurchasable: true,
  createdAt: '2026-06-01T12:00:00.000Z',
  expiresAt: '2026-06-01T12:05:00.000Z',
  hash: 'a'.repeat(64),
}

describe('CartSchema', () => {
  it('accepts a guest cart, an empty cart (version 0) and a locked line', () => {
    expect(CartSchema.safeParse(cart).success).toBe(true)
    expect(CartSchema.safeParse({ ...cart, items: [], itemCount: 0, version: 0 }).success).toBe(
      true,
    )
    expect(
      CartSchema.safeParse({ ...cart, items: [{ ...cartItem, lockedByOrderId: 'ord_1' }] }).success,
    ).toBe(true)
  })

  it('accepts line issues with details', () => {
    const issue = {
      code: 'PRICE_CHANGED',
      message: 'O preço mudou',
      details: { from: '0.1', to: '0.12' },
    }

    expect(
      CartSchema.safeParse({ ...cart, items: [{ ...cartItem, issues: [issue] }] }).success,
    ).toBe(true)
  })

  it.each([
    ['owner type', { owner: { type: 'admin', id: 'x' } }],
    ['negative version', { version: -1 }],
    ['quantity 0', { items: [{ ...cartItem, quantity: 0 }] }],
    ['quantity 100', { items: [{ ...cartItem, quantity: 100 }] }],
    ['numeric unit price', { items: [{ ...cartItem, unitPrice: 0.1 }] }],
    ['unknown issue code', { items: [{ ...cartItem, issues: [{ code: 'WEIRD', message: 'x' }] }] }],
    ['missing coupon field', { couponCode: undefined }],
  ])('rejects %s', (_label, patch) => {
    expect(CartSchema.safeParse({ ...cart, ...patch }).success).toBe(false)
  })

  it('allows a null unitPrice (edition no longer priced)', () => {
    expect(
      CartSchema.safeParse({ ...cart, items: [{ ...cartItem, unitPrice: null }] }).success,
    ).toBe(true)
  })
})

describe('MergeResultSchema', () => {
  it('accepts adjustments with a known reason', () => {
    const merged = {
      cart,
      adjustments: [{ itemId: 'ci_1', requested: 5, applied: 2, reason: 'CLAMPED_TO_STOCK' }],
    }

    expect(MergeResultSchema.safeParse(merged).success).toBe(true)
    expect(MergeResultSchema.safeParse({ cart, adjustments: [] }).success).toBe(true)
    expect(
      MergeResultSchema.safeParse({
        cart,
        adjustments: [{ itemId: 'ci_1', requested: 5, applied: 2, reason: 'BECAUSE' }],
      }).success,
    ).toBe(false)
  })
})

describe('QuoteSchema', () => {
  it('accepts a full quote', () => {
    expect(QuoteSchema.safeParse(quote).success).toBe(true)
  })

  it('accepts a quote without network, wallet or coupon (mixed-network cart)', () => {
    const mixed = {
      ...quote,
      network: null,
      walletId: null,
      walletKey: null,
      coupon: null,
      networkFee: '0',
      isPurchasable: false,
      issues: [
        {
          code: 'CHAIN_MISMATCH',
          severity: 'blocking',
          itemId: null,
          target: 'cart',
          message: 'x',
        },
      ],
    }

    expect(QuoteSchema.safeParse(mixed).success).toBe(true)
  })

  it('accepts quote issues at line level with free-form details', () => {
    const withIssue = {
      ...quote,
      lines: [
        {
          ...line,
          issues: [
            {
              code: 'PRICE_CHANGED',
              severity: 'warning',
              itemId: 'ci_1',
              message: 'x',
              details: { from: '0.1', to: '0.2' },
            },
          ],
        },
      ],
    }

    expect(QuoteSchema.safeParse(withIssue).success).toBe(true)
  })

  it.each([
    ['numeric total', { total: 0.1842 }],
    ['unknown coupon status', { coupon: { ...quote.coupon, status: 'weird' } }],
    [
      'unknown severity',
      { issues: [{ code: 'EMPTY_CART', severity: 'fatal', itemId: null, message: 'x' }] },
    ],
    [
      'unknown issue code',
      { issues: [{ code: 'NOPE', severity: 'info', itemId: null, message: 'x' }] },
    ],
    ['missing hash', { hash: undefined }],
    ['bad expiresAt', { expiresAt: 'later' }],
    ['non-boolean purchasable', { isPurchasable: 'yes' }],
  ])('rejects %s', (_label, patch) => {
    expect(QuoteSchema.safeParse({ ...quote, ...patch }).success).toBe(false)
  })
})

describe('QuoteChangeSchema', () => {
  it('accepts string, number and null values', () => {
    const base = { itemId: 'ci_1', field: 'unitPrice' }

    expect(QuoteChangeSchema.safeParse({ ...base, from: '0.1', to: '0.12' }).success).toBe(true)
    expect(
      QuoteChangeSchema.safeParse({ ...base, field: 'available', from: 3, to: 0 }).success,
    ).toBe(true)
    expect(
      QuoteChangeSchema.safeParse({ itemId: null, field: 'cart', from: null, to: 5 }).success,
    ).toBe(true)
    expect(QuoteChangeSchema.safeParse({ ...base, field: 'colour', from: 1, to: 2 }).success).toBe(
      false,
    )
  })
})

describe('cart and quote requests', () => {
  it('validates AddCartItemRequest (quantity 1..99)', () => {
    const ok = { nftId: 'nft_001', editionId: 'nft_001-open', quantity: 1 }

    expect(AddCartItemRequestSchema.safeParse(ok).success).toBe(true)
    expect(AddCartItemRequestSchema.safeParse({ ...ok, quantity: 0 }).success).toBe(false)
    expect(AddCartItemRequestSchema.safeParse({ ...ok, quantity: 100 }).success).toBe(false)
    expect(AddCartItemRequestSchema.safeParse({ ...ok, quantity: '2' }).success).toBe(false)
    expect(AddCartItemRequestSchema.safeParse({ nftId: 'x', quantity: 1 }).success).toBe(false)
  })

  it('validates UpdateCartItemRequest (minimum 1; removal uses DELETE)', () => {
    expect(UpdateCartItemRequestSchema.safeParse({ quantity: 3 }).success).toBe(true)
    expect(UpdateCartItemRequestSchema.safeParse({ quantity: 0 }).success).toBe(false)
  })

  it('normalizes the coupon code to trimmed upper case, 3-20', () => {
    expect(ApplyCouponRequestSchema.parse({ code: ' mint15 ' })).toEqual({ code: 'MINT15' })
    expect(ApplyCouponRequestSchema.safeParse({ code: 'x' }).success).toBe(false)
  })

  it('validates QuoteRequest with optional network and wallet selection', () => {
    expect(QuoteRequestSchema.safeParse({}).success).toBe(true)
    expect(QuoteRequestSchema.safeParse({ network: 'solana' }).success).toBe(true)
    expect(
      QuoteRequestSchema.safeParse({ wallet: { kind: 'saved', walletId: 'wal_1' } }).success,
    ).toBe(true)
    expect(QuoteRequestSchema.safeParse({ network: 'dogechain' }).success).toBe(false)
    expect(QuoteRequestSchema.safeParse({ wallet: { kind: 'saved' } }).success).toBe(false)
  })
})
