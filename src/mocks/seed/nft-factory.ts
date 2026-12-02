import type {
  CollectionSlug,
  EditionLabel,
  ImageRef,
  Network,
  UnavailableReason,
} from '@/contracts'
import type { EditionRecord, NftRecord } from '@/mocks/db/types'
import { collectionName } from './collections'
import { SEED_EPOCH_MS } from './constants'
import { ATTRIBUTE_POOLS, CREATORS, DESCRIPTION_SENTENCES } from './words'
import { intBetween, pick, shuffle, type Prng } from '@/mocks/util/prng'

/** Peças compartilhadas pelos NFTs de referência (escritos à mão) e pelos gerados. */

export const EDITION_DEFS: readonly {
  label: EditionLabel
  suffix: string
  supply: number
  maxPerOrder: number
}[] = [
  { label: '1/1', suffix: '1of1', supply: 1, maxPerOrder: 1 },
  { label: '1/10', suffix: '1of10', supply: 10, maxPerOrder: 5 },
  { label: '1/50', suffix: '1of50', supply: 50, maxPerOrder: 10 },
  { label: 'ABERTA', suffix: 'open', supply: 1000, maxPerOrder: 20 },
]

export interface EditionRow {
  price: string | null
  available: number
  reason?: UnavailableReason
}

/** `rows` na ordem 1/1, 1/10, 1/50, ABERTA. */
export function buildEditions(nftId: string, rows: readonly EditionRow[]): EditionRecord[] {
  return EDITION_DEFS.map((def, index) => {
    const row = rows[index]
    if (!row) throw new Error(`Faltam edições para ${nftId}`)
    return {
      id: `${nftId}-${def.suffix}`,
      nftId,
      label: def.label,
      price: row.reason ? null : row.price,
      supply: def.supply,
      available: row.available,
      maxPerOrder: def.maxPerOrder,
      unavailableReason: row.reason ?? null,
    }
  })
}

/** O Figma só tem 4 obras distintas (S8-q): a seed as reutiliza em ciclo. Arquivos em `public/images/nfts`. */
export const IMAGE_POOL_SIZE = 4
/** Lado real dos WebP (640x640). */
const IMAGE_SIZE = 640

export function poolImage(index: number, alt: string): ImageRef {
  const number = String((index % IMAGE_POOL_SIZE) + 1).padStart(2, '0')
  return { src: `/images/nfts/art-${number}.webp`, alt, width: IMAGE_SIZE, height: IMAGE_SIZE }
}

/** `count` imagens da galeria; a primeira é a principal. */
export function galleryFor(
  index: number,
  name: string,
  collection: string,
  count: number,
): ImageRef[] {
  return Array.from({ length: count }, (_, position) =>
    poolImage(
      index + position * 5,
      position === 0
        ? `${name}, obra de ${collection}`
        : `${name}, detalhe ${String(position)} da obra`,
    ),
  )
}

export function daysAgoIso(days: number, minutes = 0): string {
  return new Date(SEED_EPOCH_MS - days * 86_400_000 - minutes * 60_000).toISOString()
}

export function hex40(rng: Prng): string {
  let out = ''
  for (let i = 0; i < 40; i += 1) out += intBetween(rng, 0, 15).toString(16)
  return `0x${out}`
}

export function buildAttributes(rng: Prng): { trait: string; value: string }[] {
  const traits = shuffle(rng, Object.keys(ATTRIBUTE_POOLS)).slice(0, intBetween(rng, 2, 4))
  return traits.map((trait) => ({ trait, value: pick(rng, ATTRIBUTE_POOLS[trait] ?? []) }))
}

export interface NftParts {
  /** Número 1..64. */
  number: number
  name: string
  collection: CollectionSlug
  chain: Network
  creatorIndex: number
  contractAddress: string
  galleryCount: number
  listedAt: string
  trendingScore: number
  sentenceIndex: number
  attributes: { trait: string; value: string }[]
  rating: { average: number; count: number }
  editions: EditionRecord[]
}

export function makeNft(parts: NftParts): NftRecord {
  const id = `nft_${String(parts.number).padStart(3, '0')}`
  const creator = CREATORS[parts.creatorIndex % CREATORS.length]
  const sentences = DESCRIPTION_SENTENCES[parts.collection]
  const group = collectionName(parts.collection)
  if (!creator) throw new Error('creator')
  return {
    id,
    name: parts.name,
    creator: { name: creator.name, handle: creator.handle },
    collectionSlug: parts.collection,
    chain: parts.chain,
    images: galleryFor(parts.number - 1, parts.name, group, parts.galleryCount),
    description: `${parts.name} é uma obra de ${group.toLowerCase()} criada por ${creator.name}. ${sentences[parts.sentenceIndex % sentences.length] ?? ''}`,
    tokenId: String(7000 + parts.number * 13),
    contractAddress: parts.contractAddress,
    attributes: parts.attributes,
    rating: parts.rating,
    listedAt: parts.listedAt,
    trendingScore: parts.trendingScore,
    version: 1,
    editions: parts.editions,
  }
}
