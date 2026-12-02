import type { Cart, CartIssue, CartItem } from '@/contracts'
import { compare, parse } from '@/lib/money'
import type {
  CartItemRecord,
  CartRecord,
  EditionRecord,
  MockDbState,
  NftRecord,
} from '@/mocks/db/types'
import { collectionName } from '@/mocks/seed/collections'
import { editionStatus } from './editions'
import { getOwn } from '@/mocks/util/own'

/** Leitura do carrinho (contracts §3 e §4.4): issues recalculadas a cada leitura. */

export const PENDING_CART_ID = 'cart_pending'

export function ownerOf(ownerKey: string): { type: 'user' | 'guest'; id: string } {
  const [type, ...rest] = ownerKey.split(':')
  return { type: type === 'user' ? 'user' : 'guest', id: rest.join(':') }
}

/** Preço atual da edição; `null` quando indisponível. */
export function currentPrice(edition: EditionRecord): string | null {
  return editionStatus(edition) === 'unavailable' ? null : edition.price
}

/** Preço usado nas somas: o atual, ou `priceAtAdd` quando a edição ficou indisponível (S5-e). */
export function effectivePrice(item: CartItemRecord, edition: EditionRecord): string {
  return currentPrice(edition) ?? item.priceAtAdd
}

export function findEditionOf(
  state: Pick<MockDbState, 'nfts'>,
  nftId: string,
  editionId: string,
): { nft: NftRecord; edition: EditionRecord } | null {
  const nft = getOwn(state.nfts, nftId)
  const edition = nft?.editions.find((candidate) => candidate.id === editionId)
  return nft && edition ? { nft, edition } : null
}

export function itemIssues(item: CartItemRecord, edition: EditionRecord): CartIssue[] {
  if (item.lockedByOrderId !== null) return []
  const issues: CartIssue[] = []
  const price = currentPrice(edition)
  if (price === null) {
    issues.push({ code: 'EDITION_UNAVAILABLE', message: 'Esta edição não está disponível.' })
  } else if (compare(parse(price), parse(item.priceAtAdd)) !== 0) {
    issues.push({
      code: 'PRICE_CHANGED',
      message: `O preço mudou de ${item.priceAtAdd} para ${price} ETH.`,
      details: { from: item.priceAtAdd, to: price },
    })
  }
  if (price !== null && edition.available === 0) {
    issues.push({ code: 'OUT_OF_STOCK', message: 'Edição esgotada.' })
  } else if (price !== null && item.quantity > edition.available) {
    issues.push({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      message: `Restam apenas ${String(edition.available)} unidade(s) disponíveis.`,
      details: { available: edition.available },
    })
  }
  return issues
}

function itemView(state: MockDbState, item: CartItemRecord): CartItem | null {
  const found = findEditionOf(state, item.nftId, item.editionId)
  const image = found?.nft.images[0]
  if (!found || !image) return null
  const { nft, edition } = found
  return {
    id: item.id,
    nftId: item.nftId,
    editionId: item.editionId,
    quantity: item.quantity,
    nft: {
      name: nft.name,
      image,
      chain: nft.chain,
      collectionName: collectionName(nft.collectionSlug),
      version: nft.version,
    },
    edition: { label: edition.label, maxPerOrder: edition.maxPerOrder },
    unitPrice: currentPrice(edition),
    priceAtAdd: item.priceAtAdd,
    available: edition.available,
    lockedByOrderId: item.lockedByOrderId,
    issues: itemIssues(item, edition),
    addedAt: item.addedAt,
  }
}

/** Carrinho nunca mutado: `cart_pending`, versão 0 (S5-f). */
export function cartView(state: MockDbState, ownerKey: string, nowMs: number): Cart {
  const owner = ownerOf(ownerKey)
  const record: CartRecord | undefined = getOwn(state.carts, ownerKey)
  if (!record) {
    return {
      id: PENDING_CART_ID,
      owner,
      items: [],
      couponCode: null,
      itemCount: 0,
      version: 0,
      updatedAt: new Date(nowMs).toISOString(),
    }
  }
  const items = record.items
    .map((item) => itemView(state, item))
    .filter((view): view is CartItem => view !== null)
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id))
  return {
    id: record.id,
    owner,
    items,
    couponCode: record.couponCode,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    version: record.version,
    updatedAt: record.updatedAt,
  }
}

/** Subtotal (wei) das linhas não travadas, ao preço efetivo. */
export function unlockedSubtotal(state: MockDbState, cart: CartRecord | undefined): bigint {
  let total = 0n
  for (const item of cart?.items ?? []) {
    if (item.lockedByOrderId !== null) continue
    const found = findEditionOf(state, item.nftId, item.editionId)
    if (found) total += parse(effectivePrice(item, found.edition)) * BigInt(item.quantity)
  }
  return total
}
