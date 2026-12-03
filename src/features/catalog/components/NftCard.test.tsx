import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { NftSummary } from '@/contracts'
import { renderWithRouter } from '@/test/render-with-router'
import { NftCard } from './NftCard'

const nft: NftSummary = {
  id: 'nft_1',
  name: 'Aurora Boreal',
  creator: { name: 'Lia', handle: 'lia' },
  collection: { slug: 'arte-digital', name: 'Arte digital' },
  chain: 'ethereum',
  image: { src: '/a.png', alt: 'Aurora', width: 400, height: 400 },
  price: '1.5',
  currency: 'ETH',
  status: 'available',
  totalAvailable: 3,
  isNew: false,
  trendingScore: 1,
  listedAt: '2026-06-01T12:00:00.000Z',
  version: 1,
}

describe('NftCard', () => {
  it('names the link after the NFT and its price', async () => {
    await renderWithRouter(<NftCard nft={nft} />)

    expect(await screen.findByRole('link', { name: 'Aurora Boreal, 1.50 ETH' })).toHaveAttribute(
      'href',
      '/nft/nft_1',
    )
  })

  it('announces a sold-out NFT in the accessible name, not only in the visual badge', async () => {
    await renderWithRouter(<NftCard nft={{ ...nft, status: 'sold_out' }} />)

    expect(
      await screen.findByRole('link', { name: 'Aurora Boreal, 1.50 ETH, esgotado' }),
    ).toBeInTheDocument()
  })
})
