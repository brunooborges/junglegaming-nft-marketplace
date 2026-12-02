import type { CollectionSlug, Network } from '@/contracts'
import type { NftRecord } from '@/mocks/db/types'
import { NFT_NAMES } from './collections'
import { buildEditions, daysAgoIso, makeNft, type EditionRow } from './nft-factory'

/**
 * `nft_001`..`nft_008`: escritos à mão, com as propriedades garantidas de docs/contracts.md §8.
 * `available` já é líquido do pedido confirmado `ord_a_0001` (2 × `nft_001-1of50`, O3).
 */

interface ReferenceSpec {
  number: number
  collection: CollectionSlug
  chain: Network
  creatorIndex: number
  listedDaysAgo: number
  trendingScore: number
  rating: { average: number; count: number }
  /** 1/1, 1/10, 1/50, ABERTA. */
  rows: readonly [EditionRow, EditionRow, EditionRow, EditionRow]
}

const SPECS: readonly ReferenceSpec[] = [
  {
    number: 1,
    collection: 'arte-digital',
    chain: 'ethereum',
    creatorIndex: 0,
    listedDaysAgo: 2,
    trendingScore: 98,
    rating: { average: 4.8, count: 19 },
    rows: [
      { price: '4.20', available: 1 },
      { price: '1.25', available: 10 },
      { price: '0.45', available: 48 },
      { price: '0.08', available: 1000 },
    ],
  },
  {
    number: 2,
    collection: 'fotografia',
    chain: 'ethereum',
    creatorIndex: 1,
    listedDaysAgo: 30,
    trendingScore: 55,
    rating: { average: 4.5, count: 42 },
    rows: [
      { price: '3.10', available: 0 },
      { price: '0.95', available: 7 },
      { price: '0.30', available: 41 },
      { price: '0.06', available: 900 },
    ],
  },
  {
    number: 3,
    collection: 'musica',
    chain: 'polygon',
    creatorIndex: 2,
    listedDaysAgo: 21,
    trendingScore: 72,
    rating: { average: 4.6, count: 31 },
    rows: [
      { price: '2.00', available: 1 },
      { price: '0.65', available: 6 },
      { price: '0.22', available: 38 },
      { price: '0.05', available: 760 },
    ],
  },
  {
    number: 4,
    collection: 'arte-3d',
    chain: 'solana',
    creatorIndex: 3,
    listedDaysAgo: 45,
    trendingScore: 64,
    rating: { average: 4.3, count: 27 },
    rows: [
      { price: '1.80', available: 1 },
      { price: '0.55', available: 8 },
      { price: '0.20', available: 44 },
      { price: '0.04', available: 820 },
    ],
  },
  {
    number: 5,
    collection: 'colecionaveis',
    chain: 'ethereum',
    creatorIndex: 4,
    listedDaysAgo: 60,
    trendingScore: 40,
    rating: { average: 4.9, count: 88 },
    rows: [
      { price: '2.50', available: 0 },
      { price: '0.80', available: 0 },
      { price: '0.28', available: 0 },
      { price: '0.07', available: 0 },
    ],
  },
  {
    number: 6,
    collection: 'generativo',
    chain: 'ethereum',
    creatorIndex: 5,
    listedDaysAgo: 8,
    trendingScore: 81,
    rating: { average: 4.4, count: 15 },
    rows: [
      { price: '3.00', available: 1 },
      { price: '0.90', available: 2 },
      { price: '0.30', available: 30 },
      { price: '0.06', available: 800 },
    ],
  },
  {
    number: 7,
    collection: 'jogos',
    chain: 'ethereum',
    creatorIndex: 6,
    listedDaysAgo: 12,
    trendingScore: 77,
    rating: { average: 4.2, count: 23 },
    rows: [
      { price: '1.50', available: 1 },
      { price: '0.60', available: 9 },
      { price: '0.1', available: 50 },
      { price: '0.2', available: 1000 },
    ],
  },
  {
    number: 8,
    collection: 'utilidade',
    chain: 'polygon',
    creatorIndex: 7,
    listedDaysAgo: 75,
    trendingScore: 30,
    rating: { average: 4.0, count: 11 },
    rows: [
      { price: null, available: 1, reason: 'NOT_OFFERED' },
      { price: '0.70', available: 5 },
      { price: '0.25', available: 25 },
      { price: '0.05', available: 700 },
    ],
  },
]

const PALETTE = ['Âmbar', 'Cobre', 'Esmeralda', 'Violeta']

export function buildReferenceNfts(contracts: Record<CollectionSlug, string>): NftRecord[] {
  return SPECS.map((spec) => {
    const id = `nft_${String(spec.number).padStart(3, '0')}`
    return makeNft({
      number: spec.number,
      name: NFT_NAMES[spec.collection][0] ?? id,
      collection: spec.collection,
      chain: spec.chain,
      creatorIndex: spec.creatorIndex,
      contractAddress: contracts[spec.collection],
      galleryCount: (spec.number % 3) + 1,
      listedAt: daysAgoIso(spec.listedDaysAgo, spec.number * 37),
      trendingScore: spec.trendingScore,
      sentenceIndex: spec.number,
      attributes: [
        { trait: 'Paleta', value: PALETTE[spec.number % PALETTE.length] ?? 'Âmbar' },
        { trait: 'Raridade', value: spec.number === 1 ? 'Lendária' : 'Rara' },
      ],
      rating: spec.rating,
      editions: buildEditions(id, spec.rows),
    })
  })
}

/** Coleção de cada obra de referência: elas consomem o primeiro nome de cada lista. */
export const REFERENCE_COLLECTIONS: readonly CollectionSlug[] = SPECS.map((spec) => spec.collection)
