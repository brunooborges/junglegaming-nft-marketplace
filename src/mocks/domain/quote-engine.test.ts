import { beforeEach, describe, expect, it } from 'vitest'
import type { Network, Quote } from '@/contracts'
import type { CartItemRecord, CartRecord, MockDbState } from '@/mocks/db/types'
import { buildSeed } from '@/mocks/seed'
import { computeQuoteCore, type QuoteCore } from './quote-engine'
import { diffQuotes, hashQuote } from './quote-hash'

const NOW = Date.parse('2026-06-01T12:00:00.000Z')
let state: MockDbState

beforeEach(() => {
  state = buildSeed()
})

function item(
  editionId: string,
  quantity: number,
  extra: Partial<CartItemRecord> = {},
): CartItemRecord {
  const nftId = editionId.split('-')[0] ?? ''
  const price = state.nfts[nftId]?.editions.find((e) => e.id === editionId)?.price ?? '0'
  return {
    id: `ci_${editionId}`,
    nftId,
    editionId,
    quantity,
    priceAtAdd: price,
    lockedByOrderId: null,
    addedAt: '2026-06-01T11:00:00.000Z',
    ...extra,
  }
}

function cart(items: CartItemRecord[], couponCode: string | null = null): CartRecord {
  return {
    id: 'cart_t',
    ownerKey: 'user:usr_a',
    items,
    couponCode,
    version: 4,
    updatedAt: '2026-06-01T11:00:00.000Z',
  }
}

const wallet = (network: Network) => ({ walletId: 'wal_x', walletKey: 'wal_x', network })

function quote(
  items: CartItemRecord[],
  options: {
    coupon?: string | null
    network?: Network
    wallet?: ReturnType<typeof wallet> | null
  } = {},
): QuoteCore {
  return computeQuoteCore({
    state,
    cart: cart(items, options.coupon ?? null),
    requestedNetwork: options.network,
    wallet: options.wallet === undefined ? wallet('ethereum') : options.wallet,
    nowMs: NOW,
  })
}

const codes = (core: Pick<QuoteCore, 'issues'>): string[] => core.issues.map((i) => i.code)

describe('totals', () => {
  it('prices a purchasable ethereum cart: subtotal, fee 0.0042 and total', () => {
    const core = quote([item('nft_001-1of10', 2)])

    expect(core).toMatchObject({
      network: 'ethereum',
      subtotal: '2.5',
      discount: '0',
      networkFee: '0.0042',
      total: '2.5042',
      isPurchasable: true,
      cartVersion: 4,
      walletId: 'wal_x',
    })
    expect(core.lines[0]).toMatchObject({ unitPrice: '1.25', lineTotal: '2.5', issues: [] })
  })

  it('adds 0.1 + 0.2 exactly (nft_007)', () => {
    const core = quote([item('nft_007-1of50', 1), item('nft_007-open', 1)])

    expect(core.subtotal).toBe('0.3')
    expect(core.total).toBe('0.3042')
  })

  it.each([
    ['ethereum', '0.0042'],
    ['polygon', '0.0003'],
    ['solana', '0.0001'],
  ] as const)('charges the fixed %s network fee', (network, fee) => {
    const nft = Object.values(state.nfts).find((n) => n.chain === network)
    const edition = nft?.editions[3]?.id ?? ''

    expect(quote([item(edition, 1)], { wallet: wallet(network) }).networkFee).toBe(fee)
  })

  it('charges no fee for an empty cart', () => {
    expect(quote([]).networkFee).toBe('0')
  })

  it('works on one-wei precision with a floor discount', () => {
    const edition = state.nfts.nft_001?.editions[3]
    if (edition) edition.price = '0.000000000000000009'

    const small = quote([item('nft_001-open', 1)], { coupon: 'KURIO10' })
    expect(small.discount).toBe('0')
    expect(small.total).toBe('0.004200000000000009')
    if (edition) edition.price = '0.000000000000000019'
    expect(quote([item('nft_001-open', 1)], { coupon: 'KURIO10' }).discount).toBe(
      '0.000000000000000001',
    )
  })
})

describe('coupons', () => {
  it('applies a percent coupon with floor on the subtotal only (not on the fee)', () => {
    const core = quote([item('nft_001-1of10', 2)], { coupon: 'KURIO10' })

    expect(core.coupon).toEqual({
      code: 'KURIO10',
      status: 'applied',
      kind: 'percent',
      value: '10',
    })
    expect([core.discount, core.total]).toEqual(['0.25', '2.2542'])
  })

  it('applies a fixed coupon capped at the subtotal', () => {
    state.coupons.FIXO5 = {
      code: 'FIXO5',
      kind: 'fixed',
      value: '5',
      minSubtotal: null,
      expiresAt: '2099-01-01T00:00:00.000Z',
    }

    const core = quote([item('nft_001-1of10', 2)], { coupon: 'FIXO5' })

    expect([core.discount, core.total]).toEqual(['2.5', '0.0042'])
  })

  it('keeps the coupon but removes the discount when it expired after being applied', () => {
    const core = quote([item('nft_001-1of10', 2)], { coupon: 'EXPIRED20' })

    expect(core.coupon?.status).toBe('expired')
    expect(core.discount).toBe('0')
    expect(core.issues).toEqual([
      expect.objectContaining({ code: 'COUPON_EXPIRED', severity: 'warning' }),
    ])
    expect(core.isPurchasable).toBe(true)
  })

  it('reports min_subtotal_not_met with the minimum in details', () => {
    const core = quote([item('nft_001-1of50', 1)], { coupon: 'MINT15' })

    expect(core.coupon?.status).toBe('min_subtotal_not_met')
    expect(core.discount).toBe('0')
    expect(core.issues[0]).toMatchObject({
      code: 'COUPON_MIN_SUBTOTAL',
      details: { minSubtotal: '1.0' },
    })
  })

  it('ignores a coupon code that no longer exists', () => {
    expect(quote([item('nft_001-1of10', 1)], { coupon: 'SUMIU' }).coupon).toBeNull()
  })
})

describe('chain rules (D1)', () => {
  it('uses the common chain of the lines when no wallet or network is given', () => {
    const core = quote([item('nft_003-1of10', 1)], { wallet: null })

    expect(core.network).toBe('polygon')
    expect(core.networkFee).toBe('0.0003')
  })

  it('blocks a mixed-chain cart with network null, zero fee and a cart-level issue', () => {
    const core = quote([item('nft_001-1of10', 1), item('nft_003-1of10', 1)], { wallet: null })

    expect(core).toMatchObject({ network: null, networkFee: '0', isPurchasable: false })
    expect(core.issues[0]).toMatchObject({
      code: 'CHAIN_MISMATCH',
      target: 'cart',
      severity: 'blocking',
    })
  })

  it('flags lines whose chain differs from the wallet network (wallet network wins)', () => {
    const core = quote([item('nft_001-1of10', 1)], { wallet: wallet('polygon') })

    expect(core.network).toBe('polygon')
    expect(core.lines[0]?.issues[0]).toMatchObject({
      code: 'CHAIN_MISMATCH',
      target: 'line',
      severity: 'blocking',
    })
    expect(core.isPurchasable).toBe(false)
  })

  it('flags a wallet whose network differs from the requested network', () => {
    const core = quote([item('nft_001-1of10', 1)], {
      network: 'ethereum',
      wallet: wallet('solana'),
    })

    expect(core.issues.find((i) => i.target === 'wallet')).toMatchObject({
      code: 'CHAIN_MISMATCH',
      severity: 'blocking',
      details: { network: 'ethereum', walletNetwork: 'solana' },
    })
    expect(core.isPurchasable).toBe(false)
  })

  it('requires a wallet: WALLET_REQUIRED is informational but blocks purchase', () => {
    const core = quote([item('nft_001-1of10', 1)], { wallet: null })

    expect(core.issues).toEqual([
      expect.objectContaining({ code: 'WALLET_REQUIRED', severity: 'info' }),
    ])
    expect(core.isPurchasable).toBe(false)
    expect(core).toMatchObject({ walletId: null, walletKey: null })
  })
})

describe('stock and price issues', () => {
  it('reports OUT_OF_STOCK, QUANTITY_EXCEEDS_AVAILABLE and EDITION_UNAVAILABLE as blocking', () => {
    const exceeds = quote([item('nft_006-1of10', 3)])
    const outOfStock = quote([item('nft_002-1of1', 1)])
    const unavailable = quote([item('nft_008-1of1', 1, { priceAtAdd: '0.50' })], {
      wallet: wallet('polygon'),
    })

    expect(exceeds.lines[0]?.issues[0]).toMatchObject({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { available: 2 },
    })
    expect(outOfStock.lines[0]?.issues[0]?.code).toBe('OUT_OF_STOCK')
    expect(unavailable.lines[0]?.issues[0]?.code).toBe('EDITION_UNAVAILABLE')
    expect([exceeds, outOfStock, unavailable].every((q) => !q.isPurchasable)).toBe(true)
  })

  it('prices an unavailable line at priceAtAdd (null current price, S5-e)', () => {
    const core = quote([item('nft_008-1of1', 2, { priceAtAdd: '0.50' })], {
      wallet: wallet('polygon'),
    })

    expect(core.lines[0]).toMatchObject({ unitPrice: '0.50', lineTotal: '1' })
    expect(core.subtotal).toBe('1')
  })

  it('warns about PRICE_CHANGED without blocking', () => {
    const core = quote([item('nft_001-1of10', 1, { priceAtAdd: '1.00' })])

    expect(core.lines[0]?.issues).toEqual([
      expect.objectContaining({
        code: 'PRICE_CHANGED',
        severity: 'warning',
        details: { from: '1.00', to: '1.25' },
      }),
    ])
    expect(core.isPurchasable).toBe(true)
  })

  it('excludes lines locked by a pending order', () => {
    const core = quote([
      item('nft_001-1of10', 1),
      item('nft_001-1of50', 1, { lockedByOrderId: 'ord_1' }),
    ])

    expect(core.lines.map((l) => l.editionId)).toEqual(['nft_001-1of10'])
  })

  it('blocks an empty cart with EMPTY_CART', () => {
    const core = quote([])

    expect(core.issues).toEqual([
      expect.objectContaining({ code: 'EMPTY_CART', severity: 'blocking' }),
    ])
    expect(core).toMatchObject({ subtotal: '0', total: '0', isPurchasable: false })
  })

  it('handles a missing cart like an empty one', () => {
    const core = computeQuoteCore({
      state,
      cart: undefined,
      requestedNetwork: undefined,
      wallet: null,
      nowMs: NOW,
    })

    expect(core).toMatchObject({ cartVersion: 0, subtotal: '0', network: null })
  })
})

describe('quote hash and diff', () => {
  const asQuote = (core: QuoteCore, hash: string): Quote => ({
    ...core,
    id: 'qt_1',
    ownerKey: 'user:usr_a',
    createdAt: '2026-06-01T12:00:00.000Z',
    expiresAt: '2026-06-01T12:05:00.000Z',
    hash,
  })

  it('is stable for the same economic content and ignores nftVersion', async () => {
    const a = quote([item('nft_001-1of10', 1)])
    const b = quote([item('nft_001-1of10', 1)])
    const bumped = { ...b, lines: b.lines.map((line) => ({ ...line, nftVersion: 99 })) }

    expect(await hashQuote(a)).toBe(await hashQuote(b))
    expect(await hashQuote(bumped)).toBe(await hashQuote(a))
    expect(await hashQuote(a)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('changes with price, quantity, coupon, wallet and cart version', async () => {
    const base = quote([item('nft_001-1of10', 1)])
    const hashes = await Promise.all([
      hashQuote(base),
      hashQuote(quote([item('nft_001-1of10', 2)])),
      hashQuote(quote([item('nft_001-1of10', 1)], { coupon: 'KURIO10' })),
      hashQuote(quote([item('nft_001-1of10', 1)], { wallet: wallet('polygon') })),
      hashQuote({ ...base, cartVersion: 5 }),
    ])

    expect(new Set(hashes).size).toBe(5)
  })

  it('treats equivalent decimal spellings as the same price', async () => {
    const a = quote([item('nft_001-1of10', 1)])
    const b = { ...a, lines: a.lines.map((line) => ({ ...line, unitPrice: '1.250' })) }

    expect(await hashQuote(b)).toBe(await hashQuote(a))
  })

  it('lists what changed between two quotes', () => {
    const before = asQuote(quote([item('nft_001-1of10', 1), item('nft_001-1of50', 1)]), 'h1')
    const edition = state.nfts.nft_001?.editions[1]
    if (edition) {
      edition.price = '2.00'
      edition.available = 0
    }
    const after = asQuote(
      {
        ...quote([item('nft_001-1of10', 1, { priceAtAdd: '1.25' })], { coupon: 'KURIO10' }),
        cartVersion: 5,
      },
      'h2',
    )

    const changes = diffQuotes(before, after)

    expect(changes).toEqual(
      expect.arrayContaining([
        { itemId: 'ci_nft_001-1of10', field: 'unitPrice', from: '1.25', to: '2.00' },
        { itemId: 'ci_nft_001-1of10', field: 'available', from: 10, to: 0 },
        { itemId: 'ci_nft_001-1of10', field: 'status', from: 'purchasable', to: 'blocked' },
        { itemId: 'ci_nft_001-1of50', field: 'quantity', from: 1, to: null },
        { itemId: null, field: 'discount', from: '0', to: '0.2' },
        { itemId: null, field: 'coupon', from: null, to: 'KURIO10:applied' },
        { itemId: null, field: 'cart', from: 4, to: 5 },
      ]),
    )
  })

  it('reports quantity changes, added lines and a fee change', () => {
    const before = asQuote(quote([item('nft_001-1of10', 1)]), 'h1')
    const grown = quote([item('nft_001-1of10', 2), item('nft_001-1of50', 1)])
    const after = asQuote({ ...grown, networkFee: '0.0050' }, 'h2')

    expect(diffQuotes(before, after)).toEqual(
      expect.arrayContaining([
        { itemId: 'ci_nft_001-1of10', field: 'quantity', from: 1, to: 2 },
        { itemId: 'ci_nft_001-1of50', field: 'quantity', from: null, to: 1 },
        { itemId: null, field: 'networkFee', from: '0.0042', to: '0.0050' },
      ]),
    )
    expect(diffQuotes(before, before)).toEqual([])
    expect(codes(before)).toEqual([])
  })
})
