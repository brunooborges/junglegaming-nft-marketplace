import { describe, expect, it } from 'vitest'
import type { Quote, QuoteIssue } from '@/contracts'
import { blockingIssues, canProceed, describeQuoteIssue } from './quote-issues'

const issue = (overrides: Partial<QuoteIssue> & Pick<QuoteIssue, 'code'>): QuoteIssue => ({
  severity: 'blocking',
  itemId: null,
  message: 'x',
  ...overrides,
})

function quote(overrides: Partial<Quote> = {}): Quote {
  return {
    id: 'qt_1',
    ownerKey: 'guest:g',
    cartVersion: 1,
    network: 'ethereum',
    walletId: null,
    walletKey: null,
    lines: [
      {
        itemId: 'ci_1',
        nftId: 'nft_001',
        editionId: 'nft_001-1of10',
        nftVersion: 1,
        name: 'Emerald Ape',
        editionLabel: '1/10',
        image: { src: '/a.webp', alt: 'a', width: 1, height: 1 },
        chain: 'ethereum',
        quantity: 1,
        unitPrice: '1.25',
        lineTotal: '1.25',
        available: 5,
        issues: [],
      },
    ],
    subtotal: '1.25',
    discount: '0',
    networkFee: '0.0042',
    total: '1.2542',
    coupon: null,
    issues: [issue({ code: 'WALLET_REQUIRED', severity: 'info' })],
    isPurchasable: false,
    createdAt: '2026-06-01T12:00:00.000Z',
    expiresAt: '2026-06-01T12:05:00.000Z',
    hash: 'h',
    ...overrides,
  }
}

describe('describeQuoteIssue', () => {
  it('explains the mixed-network cart and the mismatching line or wallet by code', () => {
    expect(describeQuoteIssue(issue({ code: 'CHAIN_MISMATCH', target: 'cart' }))).toBe(
      'Seu carrinho mistura NFTs de redes diferentes. Remova os itens de uma das redes para continuar.',
    )
    expect(describeQuoteIssue(issue({ code: 'CHAIN_MISMATCH', target: 'line' }))).toBe(
      'Este item é de uma rede diferente da rede do pagamento.',
    )
    expect(describeQuoteIssue(issue({ code: 'CHAIN_MISMATCH', target: 'wallet' }))).toBe(
      'A rede da carteira escolhida é diferente da rede dos NFTs. Escolha uma carteira da mesma rede.',
    )
  })

  it('covers the remaining codes', () => {
    expect(describeQuoteIssue(issue({ code: 'EMPTY_CART' }))).toBe('Seu carrinho está vazio.')
    expect(describeQuoteIssue(issue({ code: 'WALLET_REQUIRED' }))).toBe(
      'Escolha uma carteira para continuar.',
    )
    expect(describeQuoteIssue(issue({ code: 'COUPON_EXPIRED' }))).toBe('O cupom expirou.')
    expect(describeQuoteIssue(issue({ code: 'COUPON_MIN_SUBTOTAL' }))).toBe(
      'O subtotal não atinge o mínimo do cupom.',
    )
    expect(describeQuoteIssue(issue({ code: 'PRICE_CHANGED' }))).toBe('O preço deste item mudou.')
    expect(describeQuoteIssue(issue({ code: 'OUT_OF_STOCK' }))).toBe('Este item esgotou.')
    expect(describeQuoteIssue(issue({ code: 'QUANTITY_EXCEEDS_AVAILABLE' }))).toBe(
      'A quantidade está acima do estoque disponível.',
    )
    expect(describeQuoteIssue(issue({ code: 'EDITION_UNAVAILABLE' }))).toBe(
      'Esta edição não está disponível.',
    )
  })
})

describe('blockingIssues and canProceed', () => {
  it('collects quote-level and line-level blocking issues only', () => {
    const base = quote()
    const [firstLine] = base.lines
    if (firstLine === undefined) throw new Error('fixture sem linhas')
    expect(blockingIssues(base)).toEqual([])
    const withLine = quote({
      lines: [{ ...firstLine, issues: [issue({ code: 'OUT_OF_STOCK', itemId: 'ci_1' })] }],
      issues: [issue({ code: 'CHAIN_MISMATCH', target: 'cart' })],
    })
    expect(blockingIssues(withLine).map((entry) => entry.code)).toEqual([
      'CHAIN_MISMATCH',
      'OUT_OF_STOCK',
    ])
  })

  it('lets the cart proceed to checkout without a wallet, but not when empty or blocked', () => {
    expect(canProceed(quote())).toBe(true)
    expect(canProceed(quote({ lines: [] }))).toBe(false)
    expect(canProceed(quote({ issues: [issue({ code: 'CHAIN_MISMATCH', target: 'cart' })] }))).toBe(
      false,
    )
    expect(canProceed(undefined)).toBe(false)
  })
})
