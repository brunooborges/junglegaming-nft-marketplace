import { describe, expect, it } from 'vitest'
import type { Cart, CartItem } from '@/contracts'
import { describeCartItemIssue, diffCarts } from './cart-changes'

function item(overrides: Partial<CartItem> = {}): CartItem {
  return {
    id: 'ci_1',
    nftId: 'nft_001',
    editionId: 'nft_001-1of10',
    quantity: 2,
    nft: {
      name: 'Emerald Ape #042',
      image: { src: '/a.webp', alt: 'a', width: 640, height: 640 },
      chain: 'ethereum',
      collectionName: 'Apes',
      version: 1,
    },
    edition: { label: '1/10', maxPerOrder: 5 },
    unitPrice: '1.25',
    priceAtAdd: '1.25',
    available: 8,
    lockedByOrderId: null,
    issues: [],
    addedAt: '2026-06-01T12:00:00.000Z',
    ...overrides,
  }
}

function cart(items: CartItem[]): Cart {
  return {
    id: 'cart_1',
    owner: { type: 'guest', id: 'g' },
    items,
    couponCode: null,
    itemCount: items.reduce((sum, entry) => sum + entry.quantity, 0),
    version: 3,
    updatedAt: '2026-06-01T12:00:00.000Z',
  }
}

describe('diffCarts', () => {
  it('reports nothing when price and stock are the same (own quantity edits are not changes)', () => {
    expect(diffCarts(cart([item()]), cart([item({ quantity: 4 })]))).toEqual([])
  })

  it('reports a price change with both values formatted', () => {
    const changes = diffCarts(cart([item()]), cart([item({ unitPrice: '1.375' })]))
    expect(changes).toEqual([
      {
        itemId: 'ci_1',
        kind: 'price',
        message: 'O preço de "Emerald Ape #042" mudou de 1.25 ETH para 1.375 ETH.',
      },
    ])
  })

  it('reports an edition that stopped being offered', () => {
    const changes = diffCarts(cart([item()]), cart([item({ unitPrice: null })]))
    expect(changes[0]?.message).toBe('"Emerald Ape #042" não está mais disponível para compra.')
  })

  it('reports a stock change, and sold out in particular', () => {
    expect(diffCarts(cart([item()]), cart([item({ available: 3 })]))[0]).toMatchObject({
      kind: 'availability',
      message: 'A disponibilidade de "Emerald Ape #042" mudou: restam 3.',
    })
    expect(diffCarts(cart([item()]), cart([item({ available: 0 })]))[0]?.message).toBe(
      'A disponibilidade de "Emerald Ape #042" mudou: esgotado.',
    )
  })

  it('reports price and stock separately and ignores lines that are new or gone', () => {
    const changes = diffCarts(
      cart([item(), item({ id: 'ci_gone' })]),
      cart([item({ unitPrice: '2', available: 1 }), item({ id: 'ci_new' })]),
    )
    expect(changes.map((change) => change.kind)).toEqual(['price', 'availability'])
  })
})

describe('describeCartItemIssue', () => {
  it('turns each server issue into a pt-BR line, decided by code', () => {
    expect(
      describeCartItemIssue({
        code: 'PRICE_CHANGED',
        message: 'x',
        details: { from: '1.25', to: '1.4' },
      }),
    ).toBe('Preço alterado: de 1.25 ETH para 1.40 ETH.')
    expect(describeCartItemIssue({ code: 'PRICE_CHANGED', message: 'x' })).toBe('Preço alterado.')
    expect(describeCartItemIssue({ code: 'OUT_OF_STOCK', message: 'x' })).toBe(
      'Esgotado: remova este item para continuar.',
    )
    expect(
      describeCartItemIssue({
        code: 'QUANTITY_EXCEEDS_AVAILABLE',
        message: 'x',
        details: { available: 2 },
      }),
    ).toBe('Só restam 2: reduza a quantidade.')
    expect(describeCartItemIssue({ code: 'QUANTITY_EXCEEDS_AVAILABLE', message: 'x' })).toBe(
      'Quantidade acima do disponível: reduza a quantidade.',
    )
    expect(describeCartItemIssue({ code: 'EDITION_UNAVAILABLE', message: 'x' })).toBe(
      'Edição indisponível: remova este item para continuar.',
    )
  })
})
