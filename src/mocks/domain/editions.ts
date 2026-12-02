import type { Edition, EditionStatus, NftStatus } from '@/contracts'
import { compare, parse } from '@/lib/money'
import type { EditionRecord, NftRecord } from '@/mocks/db/types'
import { NEW_WINDOW_MS, SEED_EPOCH_MS } from '@/mocks/seed/constants'

/** Regras derivadas de edição e NFT (contracts §3): status, preço de listagem, `isNew`. */

export function editionStatus(edition: EditionRecord): EditionStatus {
  if (edition.unavailableReason !== null) return 'unavailable'
  return edition.available === 0 ? 'sold_out' : 'available'
}

export function editionView(edition: EditionRecord): Edition {
  const status = editionStatus(edition)
  return {
    id: edition.id,
    nftId: edition.nftId,
    label: edition.label,
    price: status === 'unavailable' ? null : edition.price,
    supply: edition.supply,
    available: edition.available,
    maxPerOrder: edition.maxPerOrder,
    status,
    unavailableReason: edition.unavailableReason,
  }
}

function cheapest(editions: readonly EditionRecord[]): string | null {
  let best: string | null = null
  for (const edition of editions) {
    if (edition.price === null) continue
    if (best === null || compare(parse(edition.price), parse(best)) < 0) best = edition.price
  }
  return best
}

/** Menor preço entre edições `available`; se nenhuma, o menor preço não-nulo (contracts §3). */
export function listingPrice(nft: NftRecord): string {
  const available = nft.editions.filter((edition) => editionStatus(edition) === 'available')
  return cheapest(available) ?? cheapest(nft.editions) ?? '0'
}

export function nftStatus(nft: NftRecord): NftStatus {
  return nft.editions.some((edition) => editionStatus(edition) === 'available')
    ? 'available'
    : 'sold_out'
}

export function totalAvailable(nft: NftRecord): number {
  return nft.editions
    .filter((edition) => editionStatus(edition) === 'available')
    .reduce((sum, edition) => sum + edition.available, 0)
}

/** Mesma regra de `tab=new`: relativa à seed, nunca a `Date.now()`. */
export function isNewListing(nft: Pick<NftRecord, 'listedAt'>): boolean {
  return Date.parse(nft.listedAt) >= SEED_EPOCH_MS - NEW_WINDOW_MS
}

export function findEdition(nft: NftRecord, editionId: string): EditionRecord | undefined {
  return nft.editions.find((edition) => edition.id === editionId)
}
