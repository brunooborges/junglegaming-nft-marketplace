import { describe, expect, it } from 'vitest'
import type { Edition } from '@/contracts'
import {
  clampQuantity,
  editionUnavailability,
  isEditionSelectable,
  maxQuantity,
  pickDefaultEdition,
  quantityLimitNote,
  ratingStars,
} from './edition'

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'nft_x-1of10',
    nftId: 'nft_x',
    label: '1/10',
    price: '1.25',
    supply: 10,
    available: 10,
    maxPerOrder: 5,
    status: 'available',
    unavailableReason: null,
    ...overrides,
  }
}

describe('isEditionSelectable', () => {
  it('accepts an available edition with stock and a price', () => {
    expect(isEditionSelectable(edition())).toBe(true)
  })

  it.each([
    ['sold out', { status: 'sold_out', available: 0 }],
    ['unavailable', { status: 'unavailable', price: null, unavailableReason: 'PAUSED' }],
    ['no stock left despite the status', { available: 0 }],
    ['no price', { price: null }],
  ] as const)('rejects an edition that is %s', (_name, overrides) => {
    expect(isEditionSelectable(edition(overrides as Partial<Edition>))).toBe(false)
  })
})

describe('editionUnavailability', () => {
  it('is null for a purchasable edition', () => {
    expect(editionUnavailability(edition())).toBeNull()
  })

  it('names the reason for each kind of unavailability', () => {
    expect(editionUnavailability(edition({ status: 'sold_out', available: 0 }))).toBe('Esgotada')
    expect(
      editionUnavailability(
        edition({ status: 'unavailable', price: null, unavailableReason: 'PAUSED' }),
      ),
    ).toBe('Vendas pausadas')
    expect(
      editionUnavailability(
        edition({ status: 'unavailable', price: null, unavailableReason: 'NOT_OFFERED' }),
      ),
    ).toBe('Não oferecida para este NFT')
  })

  it('falls back to a generic reason when the contract gives none', () => {
    expect(editionUnavailability(edition({ status: 'unavailable', price: null }))).toBe(
      'Indisponível',
    )
    expect(editionUnavailability(edition({ available: 0 }))).toBe('Esgotada')
  })
})

describe('pickDefaultEdition', () => {
  it('picks the cheapest purchasable edition, comparing prices as decimals', () => {
    const editions = [
      edition({ id: 'a', price: '4.20', available: 1 }),
      edition({ id: 'b', price: '0.45' }),
      edition({ id: 'c', price: '0.08' }),
      edition({ id: 'd', price: '10.0' }),
    ]
    expect(pickDefaultEdition(editions)?.id).toBe('c')
  })

  it('skips editions that cannot be bought', () => {
    const editions = [
      edition({ id: 'a', price: '0.01', status: 'sold_out', available: 0 }),
      edition({ id: 'b', price: null, status: 'unavailable', unavailableReason: 'PAUSED' }),
      edition({ id: 'c', price: '2.00' }),
    ]
    expect(pickDefaultEdition(editions)?.id).toBe('c')
  })

  it('is null when nothing can be bought, and for an empty list', () => {
    expect(pickDefaultEdition([edition({ status: 'sold_out', available: 0 })])).toBeNull()
    expect(pickDefaultEdition([])).toBeNull()
  })
})

describe('maxQuantity', () => {
  it('is the smaller of the stock and the per-order cap', () => {
    expect(maxQuantity(edition({ available: 3, maxPerOrder: 5 }))).toBe(3)
    expect(maxQuantity(edition({ available: 48, maxPerOrder: 10 }))).toBe(10)
  })

  it('never exceeds the quantity accepted by the contract (99)', () => {
    expect(maxQuantity(edition({ available: 1000, maxPerOrder: 500 }))).toBe(99)
  })

  it('is 0 without a purchasable edition', () => {
    expect(maxQuantity(null)).toBe(0)
    expect(maxQuantity(edition({ status: 'sold_out', available: 0 }))).toBe(0)
  })
})

describe('clampQuantity', () => {
  it('keeps a valid quantity', () => {
    expect(clampQuantity(2, edition())).toBe(2)
  })

  it('caps at the edition limit and floors at 1', () => {
    expect(clampQuantity(9, edition({ available: 3 }))).toBe(3)
    expect(clampQuantity(0, edition())).toBe(1)
    expect(clampQuantity(-4, edition())).toBe(1)
  })

  it('stays an integer', () => {
    expect(clampQuantity(2.7, edition())).toBe(2)
    expect(clampQuantity(Number.NaN, edition())).toBe(1)
  })

  it('is 1 when there is no edition to buy (the control is disabled anyway)', () => {
    expect(clampQuantity(5, null)).toBe(1)
  })
})

describe('ratingStars', () => {
  it('rounds the average to whole stars out of five', () => {
    expect(ratingStars(4.8)).toBe(5)
    expect(ratingStars(4.4)).toBe(4)
    expect(ratingStars(0)).toBe(0)
  })

  it('is bounded to 0..5 even for garbage', () => {
    expect(ratingStars(9)).toBe(5)
    expect(ratingStars(-2)).toBe(0)
    expect(ratingStars(Number.NaN)).toBe(0)
  })
})

describe('quantityLimitNote', () => {
  it('blames the stock when it is the smaller limit', () => {
    expect(quantityLimitNote(edition({ available: 2, maxPerOrder: 5 }))).toBe(
      'Estoque limitado a 2 unidades',
    )
    expect(quantityLimitNote(edition({ available: 1, maxPerOrder: 5 }))).toBe(
      'Estoque limitado a 1 unidade',
    )
  })

  it('blames the per-order limit otherwise', () => {
    expect(quantityLimitNote(edition({ available: 10, maxPerOrder: 5 }))).toBe(
      'Máximo de 5 por pedido',
    )
    expect(quantityLimitNote(edition({ available: 5, maxPerOrder: 5 }))).toBe(
      'Máximo de 5 por pedido',
    )
  })

  it('is null without a purchasable edition', () => {
    expect(quantityLimitNote(null)).toBeNull()
    expect(quantityLimitNote(edition({ status: 'sold_out', available: 0 }))).toBeNull()
  })
})
