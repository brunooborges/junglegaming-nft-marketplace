import { describe, expect, it } from 'vitest'
import type { Quote, QuoteLine } from '@/contracts'
import { describeQuoteChanges, isSameTarget, needsReconfirmation } from './quote-diff'

function line(overrides: Partial<QuoteLine> = {}): QuoteLine {
  return {
    itemId: 'ci_1',
    nftId: 'nft_001',
    editionId: 'nft_001-open',
    nftVersion: 1,
    name: 'Emerald Ape #042',
    editionLabel: 'ABERTA',
    image: { src: '/a.webp', alt: 'a', width: 1, height: 1 },
    chain: 'ethereum',
    quantity: 2,
    unitPrice: '0.08',
    lineTotal: '0.16',
    available: 100,
    issues: [],
    ...overrides,
  }
}

function quote(overrides: Partial<Quote> = {}): Quote {
  return {
    id: 'qt_1',
    ownerKey: 'user:usr_a',
    cartVersion: 2,
    network: 'ethereum',
    walletId: 'wal_a_primary',
    walletKey: 'wal_a_primary',
    lines: [line()],
    subtotal: '0.16',
    discount: '0',
    networkFee: '0.0042',
    total: '0.1642',
    coupon: null,
    issues: [],
    isPurchasable: true,
    createdAt: '2026-06-01T12:00:00.000Z',
    expiresAt: '2026-06-01T12:05:00.000Z',
    hash: 'h1',
    ...overrides,
  }
}

describe('needsReconfirmation', () => {
  it('is false for a new id with the same content hash (silent swap)', () => {
    expect(needsReconfirmation(quote(), quote({ id: 'qt_2' }))).toBe(false)
  })

  it('is true when the hash changes', () => {
    expect(needsReconfirmation(quote(), quote({ id: 'qt_2', hash: 'h2' }))).toBe(true)
  })
})

describe('isSameTarget', () => {
  it('compares network and wallet, not content', () => {
    expect(isSameTarget(quote(), quote({ hash: 'x' }))).toBe(true)
    expect(isSameTarget(quote(), quote({ walletKey: 'oneoff:ethereum:0x1' }))).toBe(false)
    expect(isSameTarget(quote(), quote({ network: 'polygon' }))).toBe(false)
  })
})

describe('describeQuoteChanges', () => {
  it('lists the price of a line and the new total, with both values', () => {
    const next = quote({
      id: 'qt_2',
      hash: 'h2',
      lines: [line({ unitPrice: '0.1', lineTotal: '0.2' })],
      subtotal: '0.2',
      total: '0.2042',
    })
    expect(describeQuoteChanges(quote(), next)).toEqual([
      'O preço de "Emerald Ape #042" mudou de 0.08 ETH para 0.10 ETH.',
      'O total mudou de 0.1642 ETH para 0.2042 ETH.',
    ])
  })

  it('lists a line that became unavailable or disappeared, and the stock change', () => {
    const next = quote({
      hash: 'h2',
      lines: [
        line({
          available: 1,
          issues: [{ code: 'OUT_OF_STOCK', severity: 'blocking', itemId: 'ci_1', message: 'x' }],
        }),
      ],
    })
    expect(describeQuoteChanges(quote(), next)).toContain(
      'A disponibilidade de "Emerald Ape #042" mudou: restam 1.',
    )
    expect(describeQuoteChanges(quote(), quote({ hash: 'h3', lines: [] }))).toContain(
      '"Emerald Ape #042" saiu da cotação.',
    )
  })

  it('lists fee, discount and coupon changes', () => {
    const next = quote({
      hash: 'h2',
      networkFee: '0.0050',
      discount: '0.016',
      total: '0.149',
      coupon: { code: 'KURIO10', status: 'applied', kind: 'percent', value: '10' },
    })
    const messages = describeQuoteChanges(quote(), next)
    expect(messages).toContain('A taxa de rede mudou de 0.0042 ETH para 0.005 ETH.')
    expect(messages).toContain('O desconto mudou de 0.00 ETH para 0.016 ETH.')
    expect(messages).toContain('O total mudou de 0.1642 ETH para 0.149 ETH.')
  })

  it('falls back to a generic line when the hash changed for a reason not listed', () => {
    expect(describeQuoteChanges(quote(), quote({ hash: 'h2' }))).toEqual([
      'Os valores da compra mudaram. Confira antes de confirmar.',
    ])
  })
})
