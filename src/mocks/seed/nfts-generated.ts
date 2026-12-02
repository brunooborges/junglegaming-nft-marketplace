import type { CollectionSlug, Network } from '@/contracts'
import { WEI_DECIMALS, parse } from '@/lib/money'
import type { NftRecord } from '@/mocks/db/types'
import { floorToDecimals, toPriceString } from '@/mocks/util/money-round'
import { intBetween, shuffle, type Prng } from '@/mocks/util/prng'
import { CHAINS, COLLECTIONS, NFT_NAMES } from './collections'
import { buildAttributes, buildEditions, daysAgoIso, makeNft, type EditionRow } from './nft-factory'
import { REFERENCE_COLLECTIONS } from './nfts-reference'
import { must } from '@/mocks/util/must'

/** `nft_009`..`nft_064`: gerados com o PRNG da seed (a ordem das chamadas faz parte do contrato). */

const FIRST_GENERATED = 9
const LAST_GENERATED = 64
const GENERATED_COUNT = LAST_GENERATED - FIRST_GENERATED + 1
const REFERENCE_CHAINS: readonly Network[] = [
  'ethereum',
  'ethereum',
  'polygon',
  'solana',
  'ethereum',
  'ethereum',
  'ethereum',
  'polygon',
]
/** Preço de listagem 0.02 e 12.30 garantidos (em unidades de 1e-4 ETH). */
const FORCED_PRICE_UNITS: Record<number, number> = { 20: 200, 40: 123_000 }
/** Faixas aproximadamente log-uniformes, em aritmética inteira (sem `Math.exp`/`Math.log`). */
const PRICE_BUCKETS: readonly (readonly [number, number])[] = [
  [200, 999],
  [1000, 4999],
  [5000, 24_999],
  [25_000, 123_000],
]
/** NFTs totalmente esgotados. */
const SOLD_OUT_NUMBERS = new Set([17, 33, 48, 59])
const TRENDING_COUNT = 15
const NEW_COUNT = 10
const UNIT_WEI = 10n ** BigInt(WEI_DECIMALS - 4)

function unitsToDecimal(units: number): string {
  return toPriceString(BigInt(units) * UNIT_WEI)
}

/** `base × percent / 100` truncado a 4 casas e sempre acima de `floor` (preços crescentes). */
function scaledPrice(base: string, percent: number, floor: string): string {
  const scaled = floorToDecimals((parse(base) * BigInt(percent)) / 100n, 4)
  const minimum = parse(floor) + UNIT_WEI
  return toPriceString(scaled < minimum ? minimum : scaled)
}

/** ABERTA = preço de listagem; as edições mais raras custam progressivamente mais. */
function priceLadder(rng: Prng, listing: string): [string, string, string, string] {
  const fifty = scaledPrice(listing, intBetween(rng, 150, 250), listing)
  const ten = scaledPrice(listing, intBetween(rng, 300, 500), fifty)
  const one = scaledPrice(listing, intBetween(rng, 600, 1200), ten)
  return [one, ten, fifty, listing]
}

function editionRows(rng: Prng, number: number, listing: string): EditionRow[] {
  const [one, ten, fifty, open] = priceLadder(rng, listing)
  const soldOut = SOLD_OUT_NUMBERS.has(number)
  const rows: EditionRow[] = [
    { price: one, available: rng.next() < 0.12 ? 0 : 1 },
    { price: ten, available: intBetween(rng, 2, 10) },
    { price: fifty, available: intBetween(rng, 8, 50) },
    { price: open, available: intBetween(rng, 300, 1000) },
  ]
  for (let index = 0; index < 3; index += 1) {
    const row = rows[index]
    const flagged = rng.next() < 0.1
    const reason = rng.next() < 0.7 ? 'NOT_OFFERED' : 'PAUSED'
    if (row && flagged && !soldOut) rows[index] = { ...row, reason }
  }
  return soldOut ? rows.map((row) => ({ price: row.price, available: 0 })) : rows
}

function chainSchedule(rng: Prng): Network[] {
  const pool = CHAINS.flatMap((chain) => {
    const used = REFERENCE_CHAINS.filter((id) => id === chain.id).length
    return Array.from({ length: chain.count - used }, () => chain.id)
  })
  return shuffle(rng, pool)
}

function collectionSchedule(rng: Prng): CollectionSlug[] {
  const pool = COLLECTIONS.flatMap((collection) => {
    const used = REFERENCE_COLLECTIONS.filter((slug) => slug === collection.slug).length
    return Array.from({ length: collection.count - used }, () => collection.slug)
  })
  return shuffle(rng, pool)
}

export function buildGeneratedNfts(
  rng: Prng,
  contracts: Record<CollectionSlug, string>,
): NftRecord[] {
  const chains = chainSchedule(rng)
  const collections = collectionSchedule(rng)
  const order = shuffle(
    rng,
    Array.from({ length: GENERATED_COUNT }, (_, index) => index),
  )
  const trending = new Set(order.slice(0, TRENDING_COUNT))
  const fresh = new Set(order.slice(TRENDING_COUNT, TRENDING_COUNT + NEW_COUNT))
  const used = new Map<CollectionSlug, number>(
    COLLECTIONS.map((c) => [
      c.slug,
      REFERENCE_COLLECTIONS.filter((slug) => slug === c.slug).length,
    ]),
  )

  return Array.from({ length: GENERATED_COUNT }, (_, index) => {
    const number = FIRST_GENERATED + index
    const id = `nft_${String(number).padStart(3, '0')}`
    const collection = must(collections[index], 'coleção')
    const nameIndex = used.get(collection) ?? 0
    used.set(collection, nameIndex + 1)

    const [low, high] = must(PRICE_BUCKETS[intBetween(rng, 0, 3)], 'faixa de preço')
    const units = FORCED_PRICE_UNITS[number] ?? intBetween(rng, low, high)
    const rows = editionRows(rng, number, unitsToDecimal(units))
    const days = fresh.has(index) ? intBetween(rng, 1, 13) : intBetween(rng, 15, 119)

    return makeNft({
      number,
      name: NFT_NAMES[collection][nameIndex] ?? `Obra ${String(number)}`,
      collection,
      chain: must(chains[index], 'rede'),
      creatorIndex: intBetween(rng, 0, 11),
      contractAddress: contracts[collection],
      galleryCount: intBetween(rng, 1, 3),
      listedAt: daysAgoIso(days, intBetween(rng, 0, 1439)),
      trendingScore: trending.has(index) ? intBetween(rng, 70, 100) : intBetween(rng, 0, 69),
      sentenceIndex: intBetween(rng, 0, 1),
      attributes: buildAttributes(rng),
      rating: { average: intBetween(rng, 38, 50) / 10, count: intBetween(rng, 3, 120) },
      editions: buildEditions(id, rows),
    })
  })
}
