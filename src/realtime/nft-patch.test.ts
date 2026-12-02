import { describe, expect, it } from 'vitest'
import {
  HighlightsSchema,
  NftDetailSchema,
  NftListPageSchema,
  RelatedNftsSchema,
  type Highlights,
  type NftDetail,
  type NftListPage,
  type RelatedNfts,
} from '@/contracts'
import { request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'
import { nftUpdatedEvent } from '@/test/realtime-events'
import { patchDetail, patchHighlights, patchPage, patchRelated, patchSummary } from './nft-patch'

setupMockServer()

let detail: NftDetail
let page: NftListPage
let highlights: Highlights
let related: RelatedNfts

async function load(): Promise<void> {
  detail = await request(NftDetailSchema, { url: '/nfts/nft_001' })
  page = await request(NftListPageSchema, { url: '/nfts' })
  highlights = await request(HighlightsSchema, { url: '/highlights' })
  related = await request(RelatedNftsSchema, { url: '/nfts/nft_001/related' })
}

describe('patchDetail', () => {
  it('replaces the mutable fields and the editions by id, without touching the input', async () => {
    await load()
    const before = structuredClone(detail)
    const event = nftUpdatedEvent(detail, {
      version: detail.version + 1,
      price: '9.99',
      firstEditionPrice: '9.99',
      firstEditionAvailable: 0,
    })

    const next = patchDetail(detail, event)

    expect(next).not.toBe(detail)
    expect(detail).toEqual(before)
    expect(next.version).toBe(detail.version + 1)
    expect(next.price).toBe('9.99')
    expect(next.totalAvailable).toBe(event.payload.totalAvailable)
    expect(next.editions[0]).toMatchObject({ price: '9.99', available: 0 })
    expect(next.editions.slice(1)).toEqual(detail.editions.slice(1))
    expect(next.name).toBe(detail.name)
    expect(next.description).toBe(detail.description)
  })

  it.each([
    ['the same version', 5],
    ['an older version', 4],
  ])('returns the same object for %s', async (_label, eventVersion) => {
    await load()
    const current = { ...detail, version: 5 }
    const event = nftUpdatedEvent(detail, { version: eventVersion, price: '9.99' })

    expect(patchDetail(current, event)).toBe(current)
  })

  it('returns the same object when the event is for another NFT', async () => {
    await load()
    const other = { ...detail, id: 'nft_002' }
    const event = nftUpdatedEvent(other, { version: detail.version + 1, price: '9.99' })

    expect(patchDetail(detail, event)).toBe(detail)
  })

  it('keeps editions that the event does not mention', async () => {
    await load()
    const event = nftUpdatedEvent(detail, { version: detail.version + 1, price: '9.99' })
    const partial = {
      ...event,
      payload: { ...event.payload, editions: event.payload.editions.slice(0, 1) },
    }

    const next = patchDetail(detail, partial)

    expect(next.editions).toHaveLength(4)
    expect(next.editions.slice(1)).toEqual(detail.editions.slice(1))
  })
})

describe('patchSummary', () => {
  it('replaces price, status, stock and version only', async () => {
    await load()
    const summary = page.items[0]
    if (!summary) throw new Error('catalog empty')
    const event = nftUpdatedEvent(
      { ...detail, id: summary.id },
      {
        version: summary.version + 3,
        price: '7.50',
      },
    )

    const next = patchSummary(summary, event)

    expect(next).toMatchObject({ price: '7.50', version: summary.version + 3 })
    expect(next.name).toBe(summary.name)
    expect(next.image).toBe(summary.image)
  })

  it('is a no-op for a stale version', async () => {
    await load()
    const summary = page.items[0]
    if (!summary) throw new Error('catalog empty')
    const event = nftUpdatedEvent({ ...detail, id: summary.id }, { version: summary.version })

    expect(patchSummary(summary, event)).toBe(summary)
  })
})

describe('containers', () => {
  it('patchPage patches only the matching item and keeps the identity when nothing matches', async () => {
    await load()
    const target = page.items.find((item) => item.id === 'nft_001')
    if (!target) throw new Error('nft_001 not on the first page')
    const event = nftUpdatedEvent(detail, { version: target.version + 1, price: '9.99' })

    const next = patchPage(page, event)

    expect(next.items.find((item) => item.id === 'nft_001')?.price).toBe('9.99')
    expect(next.items.filter((item) => item.id !== 'nft_001')).toEqual(
      page.items.filter((item) => item.id !== 'nft_001'),
    )
    const unrelated = nftUpdatedEvent({ ...detail, id: 'nft_zzz' }, { version: 99 })
    expect(patchPage(page, unrelated)).toBe(page)
  })

  it('patchHighlights patches the featured NFT and the items', async () => {
    await load()
    const featured = highlights.featured
    if (!featured) throw new Error('no featured NFT')
    const event = nftUpdatedEvent(detail, { version: featured.version + 1, price: '9.99' })

    const next = patchHighlights(highlights, event)

    expect(next.featured?.price).toBe('9.99')
    expect(patchHighlights({ featured: null, items: [] }, event)).toEqual({
      featured: null,
      items: [],
    })
  })

  it('patchRelated keeps the identity when the NFT is not related', async () => {
    await load()
    const event = nftUpdatedEvent({ ...detail, id: 'nft_zzz' }, { version: 99 })

    expect(patchRelated(related, event)).toBe(related)
  })
})
