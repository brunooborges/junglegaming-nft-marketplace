import type { AddCartItemRequest, MergeAdjustment } from '@/contracts'
import { compare, parse } from '@/lib/money'
import type { CartItemRecord, CartRecord, EditionRecord, MockDbState } from '@/mocks/db/types'
import { httpError } from '@/mocks/util/http-error'
import { nextId } from '@/mocks/util/sequence-ids'
import { findEditionOf, unlockedSubtotal } from './cart'
import { editionStatus } from './editions'
import { getOwn } from '@/mocks/util/own'

/** Mutações do carrinho (contracts §4.4) sobre o rascunho da transação. */

function quantityError(edition: EditionRecord, inCart: number) {
  return httpError.conflict('QUANTITY_EXCEEDS_AVAILABLE', {
    details: { available: edition.available, maxPerOrder: edition.maxPerOrder, inCart },
  })
}

/** Quantidade máxima por linha: `min(disponível, maxPerOrder)`; 0 se indisponível. */
export function lineLimit(edition: EditionRecord): number {
  return editionStatus(edition) === 'unavailable'
    ? 0
    : Math.min(edition.available, edition.maxPerOrder)
}

export function getOrCreateCart(draft: MockDbState, ownerKey: string, nowIso: string): CartRecord {
  const existing = getOwn(draft.carts, ownerKey)
  if (existing) return existing
  const created: CartRecord = {
    id: nextId(draft, 'cart'),
    ownerKey,
    items: [],
    couponCode: null,
    version: 0,
    updatedAt: nowIso,
  }
  draft.carts[ownerKey] = created
  return created
}

export function touch(cart: CartRecord, nowIso: string): void {
  cart.version += 1
  cart.updatedAt = nowIso
}

function findItem(cart: CartRecord | undefined, itemId: string): CartItemRecord {
  const item = cart?.items.find((candidate) => candidate.id === itemId)
  if (!item) throw httpError.notFound('CART_ITEM_NOT_FOUND')
  return item
}

function assertUnlocked(item: CartItemRecord): void {
  if (item.lockedByOrderId !== null) throw httpError.conflict('CART_ITEM_LOCKED')
}

/** CART-2. */
export function addItem(
  draft: MockDbState,
  ownerKey: string,
  request: AddCartItemRequest,
  nowIso: string,
): void {
  if (!getOwn(draft.nfts, request.nftId)) throw httpError.notFound('NFT_NOT_FOUND')
  const found = findEditionOf(draft, request.nftId, request.editionId)
  if (!found) throw httpError.notFound('EDITION_NOT_FOUND')
  const { edition } = found
  if (editionStatus(edition) === 'unavailable') throw httpError.conflict('EDITION_UNAVAILABLE')
  if (edition.available === 0) throw httpError.conflict('OUT_OF_STOCK')

  const cart = getOrCreateCart(draft, ownerKey, nowIso)
  const line = cart.items.find(
    (item) => item.nftId === request.nftId && item.editionId === request.editionId,
  )
  if (line) assertUnlocked(line)
  const inCart = line?.quantity ?? 0
  if (inCart + request.quantity > lineLimit(edition)) throw quantityError(edition, inCart)

  if (line) {
    line.quantity += request.quantity
  } else {
    cart.items.push({
      id: nextId(draft, 'ci'),
      nftId: request.nftId,
      editionId: request.editionId,
      quantity: request.quantity,
      priceAtAdd: edition.price ?? '0',
      lockedByOrderId: null,
      addedAt: nowIso,
    })
  }
  touch(cart, nowIso)
}

/** CART-3: reduzir sempre pode; aumentar respeita o limite. */
export function updateQuantity(
  draft: MockDbState,
  ownerKey: string,
  itemId: string,
  quantity: number,
  nowIso: string,
): void {
  const cart = getOwn(draft.carts, ownerKey)
  const item = findItem(cart, itemId)
  assertUnlocked(item)
  const found = findEditionOf(draft, item.nftId, item.editionId)
  if (found && quantity > item.quantity) {
    if (editionStatus(found.edition) === 'unavailable')
      throw httpError.conflict('EDITION_UNAVAILABLE')
    if (quantity > lineLimit(found.edition)) throw quantityError(found.edition, item.quantity)
  }
  item.quantity = quantity
  if (cart) touch(cart, nowIso)
}

/** CART-4: idempotente; linha travada → 409. */
export function removeItem(
  draft: MockDbState,
  ownerKey: string,
  itemId: string,
  nowIso: string,
): void {
  const cart = getOwn(draft.carts, ownerKey)
  const item = cart?.items.find((candidate) => candidate.id === itemId)
  if (!cart || !item) return
  assertUnlocked(item)
  cart.items = cart.items.filter((candidate) => candidate.id !== itemId)
  touch(cart, nowIso)
}

/** CART-5. */
export function applyCoupon(
  draft: MockDbState,
  ownerKey: string,
  code: string,
  nowMs: number,
): void {
  const coupon = getOwn(draft.coupons, code)
  if (!coupon) throw httpError.badRequest('COUPON_INVALID')
  if (nowMs >= Date.parse(coupon.expiresAt)) throw httpError.badRequest('COUPON_EXPIRED')
  const nowIso = new Date(nowMs).toISOString()
  const cart = getOrCreateCart(draft, ownerKey, nowIso)
  if (
    coupon.minSubtotal !== null &&
    compare(unlockedSubtotal(draft, cart), parse(coupon.minSubtotal)) < 0
  ) {
    throw httpError.badRequest('COUPON_MIN_SUBTOTAL', {
      details: { minSubtotal: coupon.minSubtotal },
    })
  }
  cart.couponCode = coupon.code
  touch(cart, nowIso)
}

/** CART-6: idempotente. */
export function removeCoupon(draft: MockDbState, ownerKey: string, nowIso: string): void {
  const cart = getOwn(draft.carts, ownerKey)
  if (!cart?.couponCode) return
  cart.couponCode = null
  touch(cart, nowIso)
}

function mergeReason(edition: EditionRecord): MergeAdjustment['reason'] {
  if (editionStatus(edition) === 'unavailable' || edition.available === 0) return 'OUT_OF_STOCK'
  return edition.available < edition.maxPerOrder ? 'CLAMPED_TO_STOCK' : 'CLAMPED_TO_MAX_PER_ORDER'
}

/**
 * CART-7: soma as linhas do visitante às do usuário, limitando ao estoque e a `maxPerOrder`
 * (a quantidade que o usuário já tinha nunca diminui). `requested` é a quantidade final desejada
 * da linha; só há ajuste quando `applied < requested`.
 */
export function mergeGuestCart(
  draft: MockDbState,
  userKey: string,
  guestKey: string,
  nowIso: string,
): MergeAdjustment[] {
  const guest = getOwn(draft.carts, guestKey)
  if (!guest) return []
  const adjustments: MergeAdjustment[] = []
  const cart = getOrCreateCart(draft, userKey, nowIso)

  for (const guestItem of guest.items) {
    const found = findEditionOf(draft, guestItem.nftId, guestItem.editionId)
    if (!found) continue
    const own = cart.items.find(
      (item) =>
        item.nftId === guestItem.nftId &&
        item.editionId === guestItem.editionId &&
        item.lockedByOrderId === null,
    )
    const requested = (own?.quantity ?? 0) + guestItem.quantity
    const applied = Math.max(own?.quantity ?? 0, Math.min(requested, lineLimit(found.edition)))
    // Só uma linha realmente criada ganha um id `ci_` novo; uma linha descartada (applied 0)
    // é reportada com o id da linha do visitante.
    let itemId = own?.id ?? guestItem.id
    if (own) {
      own.quantity = applied
    } else if (applied > 0) {
      itemId = nextId(draft, 'ci')
      cart.items.push({
        id: itemId,
        nftId: guestItem.nftId,
        editionId: guestItem.editionId,
        quantity: applied,
        priceAtAdd: guestItem.priceAtAdd,
        lockedByOrderId: null,
        addedAt: guestItem.addedAt,
      })
    }
    if (applied < requested) {
      adjustments.push({ itemId, requested, applied, reason: mergeReason(found.edition) })
    }
  }
  cart.couponCode ??= guest.couponCode
  Reflect.deleteProperty(draft.carts, guestKey)
  touch(cart, nowIso)
  return adjustments
}
