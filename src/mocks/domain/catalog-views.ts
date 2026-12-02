import type { CatalogFacets, Highlights, NftDetail, NftSummary } from '@/contracts'
import { compare, parse } from '@/lib/money'
import type { MockDbState, NftRecord } from '@/mocks/db/types'
import { CHAINS, COLLECTIONS, collectionName } from '@/mocks/seed/collections'
import { FEATURED_NFT_ID, HIGHLIGHTS_SIZE } from '@/mocks/seed/constants'
import { toPriceString } from '@/mocks/util/money-round'
import { editionView, isNewListing, listingPrice, nftStatus, totalAvailable } from './editions'
import { getOwn } from '@/mocks/util/own'

/** Projeções de leitura do catálogo (contracts §3 e §4.2). */

export const RELATED_LIMIT = 4

export function summaryOf(nft: NftRecord): NftSummary {
  const image = nft.images[0]
  if (!image) throw new Error(`${nft.id} sem imagem`)
  return {
    id: nft.id,
    name: nft.name,
    creator: nft.creator,
    collection: { slug: nft.collectionSlug, name: collectionName(nft.collectionSlug) },
    chain: nft.chain,
    image,
    price: listingPrice(nft),
    currency: 'ETH',
    status: nftStatus(nft),
    totalAvailable: totalAvailable(nft),
    isNew: isNewListing(nft),
    trendingScore: nft.trendingScore,
    listedAt: nft.listedAt,
    version: nft.version,
  }
}

export function detailOf(nft: NftRecord): NftDetail {
  return {
    ...summaryOf(nft),
    description: nft.description,
    images: nft.images,
    tokenId: nft.tokenId,
    contractAddress: nft.contractAddress,
    attributes: nft.attributes,
    rating: nft.rating,
    editions: nft.editions.map(editionView),
  }
}

/** Todos os NFTs em ordem de id. */
export function allNfts(state: MockDbState): NftRecord[] {
  return Object.values(state.nfts)
}

/** Contagens globais e estáticas (O4): não dependem de filtros nem do cenário `catalog-empty`. */
export function catalogFacets(state: MockDbState): CatalogFacets {
  const nfts = allNfts(state)
  const prices = nfts.map((nft) => parse(listingPrice(nft)))
  const min = prices.reduce((a, b) => (compare(a, b) <= 0 ? a : b))
  const max = prices.reduce((a, b) => (compare(a, b) >= 0 ? a : b))
  return {
    collections: COLLECTIONS.map(({ slug, name }) => ({
      slug,
      name,
      count: nfts.filter((nft) => nft.collectionSlug === slug).length,
    })),
    chains: CHAINS.map(({ id, name }) => ({
      id,
      name,
      count: nfts.filter((nft) => nft.chain === id).length,
    })),
    priceRange: { min: toPriceString(min), max: toPriceString(max) },
  }
}

export function highlightsOf(state: MockDbState, options: { empty?: boolean } = {}): Highlights {
  if (options.empty) return { featured: null, items: [] }
  const featured = getOwn(state.nfts, FEATURED_NFT_ID)
  const items = allNfts(state)
    .filter((nft) => nft.id !== FEATURED_NFT_ID)
    .sort((a, b) => b.trendingScore - a.trendingScore || a.id.localeCompare(b.id))
    .slice(0, HIGHLIGHTS_SIZE)
    .map(summaryOf)
  return { featured: featured ? summaryOf(featured) : null, items }
}

/** Mesma coleção, depois mesma rede (ambos por id), sem o próprio; `null` se o NFT não existe. */
export function relatedOf(state: MockDbState, nftId: string): NftSummary[] | null {
  const base = getOwn(state.nfts, nftId)
  if (!base) return null
  const others = allNfts(state).filter((nft) => nft.id !== nftId)
  const sameCollection = others.filter((nft) => nft.collectionSlug === base.collectionSlug)
  const sameChain = others.filter(
    (nft) => nft.chain === base.chain && nft.collectionSlug !== base.collectionSlug,
  )
  return [...sameCollection, ...sameChain].slice(0, RELATED_LIMIT).map(summaryOf)
}
