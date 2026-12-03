import { describe, expect, it } from 'vitest'
import { CartSchema, MergeResultSchema, type Cart } from '@/contracts'
import { request } from '@/lib/http/client'
import { GUEST_ID, OTHER_GUEST_ID, setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

const getCart = () => request(CartSchema, { url: '/cart' })
const add = (nftId: string, editionId: string, quantity: number) =>
  request(CartSchema, { method: 'POST', url: '/cart/items', data: { nftId, editionId, quantity } })
const patch = (itemId: string, quantity: number) =>
  request(CartSchema, { method: 'PATCH', url: `/cart/items/${itemId}`, data: { quantity } })
const remove = (itemId: string) =>
  request(CartSchema, { method: 'DELETE', url: `/cart/items/${itemId}` })
const applyCoupon = (code: string) =>
  request(CartSchema, { method: 'PUT', url: '/cart/coupon', data: { code } })
const merge = (headers: Record<string, string> = {}) =>
  request(MergeResultSchema, { method: 'POST', url: '/cart/merge', headers })
function line(cart: Cart, editionId: string) {
  const found = cart.items.find((item) => item.editionId === editionId)
  if (!found) throw new Error(`linha ${editionId} ausente`)
  return found
}

describe('authentication of cart routes (legend G)', () => {
  it('answers 401 UNAUTHENTICATED without a Bearer or a guest id', async () => {
    await expect(getCart()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
  })

  it('answers 400 VALIDATION_ERROR for a malformed X-Guest-Id', async () => {
    identity.asGuest('not-a-uuid')

    await expect(getCart()).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: { 'X-Guest-Id': [{ code: 'INVALID_FORMAT' }] },
    })
  })

  it('never falls back to the guest cart when the Bearer is invalid', async () => {
    await expect(
      request(CartSchema, {
        url: '/cart',
        headers: { Authorization: 'Bearer nope', 'X-Guest-Id': GUEST_ID },
      }),
    ).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
  })

  it('answers SESSION_EXPIRED for an expired Bearer even with a guest id', async () => {
    identity.loginAs('a')
    app.control.expireSessions()

    await expect(
      request(CartSchema, { url: '/cart', headers: { 'X-Guest-Id': GUEST_ID } }),
    ).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' })
  })

  it('ignores X-Guest-Id when a valid Bearer is present', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of10', 1)
    identity.loginAs('a')

    const cart = await request(CartSchema, { url: '/cart', headers: { 'X-Guest-Id': GUEST_ID } })

    expect(cart.owner).toEqual({ type: 'user', id: 'usr_a' })
    expect(cart.items).toEqual([])
  })
})

describe('GET /cart (CART-1)', () => {
  it('projects a missing cart as an empty cart_pending with version 0', async () => {
    identity.asGuest()

    expect(await getCart()).toMatchObject({
      id: 'cart_pending',
      owner: { type: 'guest', id: GUEST_ID },
      items: [],
      itemCount: 0,
      version: 0,
      couponCode: null,
    })
  })

  it('returns the seeded cart of user B with current prices and no issues', async () => {
    identity.loginAs('b')

    const cart = await getCart()

    expect(cart).toMatchObject({ id: 'cart_b', version: 1, itemCount: 1 })
    expect(cart.items[0]).toMatchObject({
      editionId: 'nft_006-1of10',
      quantity: 1,
      unitPrice: '0.90',
      priceAtAdd: '0.90',
      available: 2,
      lockedByOrderId: null,
      issues: [],
    })
  })
})

describe('POST /cart/items (CART-2)', () => {
  it('adds a line at the current price and bumps the version', async () => {
    identity.asGuest()

    const cart = await add('nft_001', 'nft_001-1of10', 2)

    expect(cart).toMatchObject({ itemCount: 2, version: 1 })
    expect(cart.id).toMatch(/^cart_\d{6}$/)
    expect(line(cart, 'nft_001-1of10')).toMatchObject({
      quantity: 2,
      priceAtAdd: '1.25',
      unitPrice: '1.25',
    })
  })

  it('sums into the existing line of the same NFT and edition', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of10', 2)

    const cart = await add('nft_001', 'nft_001-1of10', 1)

    expect(cart.items).toHaveLength(1)
    expect(cart).toMatchObject({ itemCount: 3, version: 2 })
  })

  it('allows mixed networks in the cart (the chain mismatch blocks only at quote time)', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of10', 1)

    expect((await add('nft_003', 'nft_003-1of10', 1)).items).toHaveLength(2)
  })

  it('caps the final quantity at min(available, maxPerOrder) with typed details', async () => {
    identity.asGuest()

    await expect(add('nft_006', 'nft_006-1of10', 3)).rejects.toMatchObject({
      status: 409,
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { available: 2, maxPerOrder: 5, inCart: 0 },
    })
    await add('nft_006', 'nft_006-1of10', 2)
    await expect(add('nft_006', 'nft_006-1of10', 1)).rejects.toMatchObject({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { available: 2, maxPerOrder: 5, inCart: 2 },
    })
    await expect(add('nft_001', 'nft_001-1of1', 2)).rejects.toMatchObject({
      details: { maxPerOrder: 1 },
    })
  })

  it('answers the 404 and 409 catalog errors', async () => {
    identity.asGuest()

    await expect(add('nft_999', 'nft_999-1of1', 1)).rejects.toMatchObject({
      status: 404,
      code: 'NFT_NOT_FOUND',
    })
    await expect(add('nft_001', 'nft_002-1of1', 1)).rejects.toMatchObject({
      status: 404,
      code: 'EDITION_NOT_FOUND',
    })
    await expect(add('nft_005', 'nft_005-1of10', 1)).rejects.toMatchObject({
      status: 409,
      code: 'OUT_OF_STOCK',
    })
    await expect(add('nft_002', 'nft_002-1of1', 1)).rejects.toMatchObject({ code: 'OUT_OF_STOCK' })
    await expect(add('nft_008', 'nft_008-1of1', 1)).rejects.toMatchObject({
      status: 409,
      code: 'EDITION_UNAVAILABLE',
    })
  })

  it('validates the quantity range 1..99', async () => {
    identity.asGuest()

    await expect(add('nft_001', 'nft_001-1of10', 0)).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
    await expect(add('nft_001', 'nft_001-1of10', 100)).rejects.toMatchObject({ status: 400 })
  })
})

describe('PATCH and DELETE /cart/items/:itemId (CART-3, CART-4)', () => {
  it('increases within limits and decreases freely', async () => {
    identity.asGuest()
    const created = line(await add('nft_001', 'nft_001-1of50', 2), 'nft_001-1of50')

    expect(line(await patch(created.id, 5), 'nft_001-1of50').quantity).toBe(5)
    expect(line(await patch(created.id, 1), 'nft_001-1of50').quantity).toBe(1)
    await expect(patch(created.id, 11)).rejects.toMatchObject({
      status: 409,
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { maxPerOrder: 10, inCart: 1 },
    })
  })

  it('accepts a reduction even when the quantity is above the current stock', async () => {
    identity.loginAs('b')
    const cart = await getCart()
    const item = line(cart, 'nft_006-1of10')
    await patch(item.id, 2)
    app.control.patchNft('nft_006', { editions: [{ id: 'nft_006-1of10', available: 1 }] })

    const stale = await getCart()
    expect(line(stale, 'nft_006-1of10').issues.map((issue) => issue.code)).toEqual([
      'QUANTITY_EXCEEDS_AVAILABLE',
    ])
    expect(line(await patch(item.id, 2), 'nft_006-1of10').quantity).toBe(2)
    await expect(patch(item.id, 3)).rejects.toMatchObject({ code: 'QUANTITY_EXCEEDS_AVAILABLE' })
    expect(line(await patch(item.id, 1), 'nft_006-1of10').issues).toEqual([])
  })

  it('answers 404 CART_ITEM_NOT_FOUND, also for another owner line', async () => {
    identity.loginAs('b')
    const itemId = line(await getCart(), 'nft_006-1of10').id
    identity.asGuest()

    await expect(patch(itemId, 1)).rejects.toMatchObject({
      status: 404,
      code: 'CART_ITEM_NOT_FOUND',
    })
    await expect(patch('ci_nope', 1)).rejects.toMatchObject({ code: 'CART_ITEM_NOT_FOUND' })
  })

  it('removes a line, idempotently, and keeps the version counting', async () => {
    identity.asGuest()
    const created = line(await add('nft_001', 'nft_001-1of10', 1), 'nft_001-1of10')

    const removed = await remove(created.id)
    const again = await remove(created.id)

    expect(removed).toMatchObject({ items: [], version: 2 })
    expect(again.version).toBe(2)
  })

  it('refuses to change or remove a line locked by a pending order', async () => {
    identity.loginAs('b')
    const itemId = line(await getCart(), 'nft_006-1of10').id
    app.db.transaction((draft) => {
      const item = draft.carts['user:usr_b']?.items[0]
      if (item) item.lockedByOrderId = 'ord_000001'
    })

    await expect(patch(itemId, 2)).rejects.toMatchObject({ status: 409, code: 'CART_ITEM_LOCKED' })
    await expect(remove(itemId)).rejects.toMatchObject({ status: 409, code: 'CART_ITEM_LOCKED' })
    await expect(add('nft_006', 'nft_006-1of10', 1)).rejects.toMatchObject({
      code: 'CART_ITEM_LOCKED',
    })
    const cart = await getCart()
    expect(line(cart, 'nft_006-1of10')).toMatchObject({ lockedByOrderId: 'ord_000001', issues: [] })
  })
})

describe('cart issues are recomputed on every read', () => {
  it('reports PRICE_CHANGED, OUT_OF_STOCK and EDITION_UNAVAILABLE', async () => {
    identity.loginAs('b')
    app.control.patchNft('nft_006', { editions: [{ id: 'nft_006-1of10', price: '1.20' }] })
    const changed = line(await getCart(), 'nft_006-1of10')
    expect(changed.unitPrice).toBe('1.20')
    expect(changed.issues).toEqual([
      expect.objectContaining({ code: 'PRICE_CHANGED', details: { from: '0.90', to: '1.20' } }),
    ])

    app.control.patchNft('nft_006', { editions: [{ id: 'nft_006-1of10', available: 0 }] })
    expect(line(await getCart(), 'nft_006-1of10').issues.map((i) => i.code)).toEqual([
      'PRICE_CHANGED',
      'OUT_OF_STOCK',
    ])

    app.control.patchNft('nft_006', { editions: [{ id: 'nft_006-1of10', status: 'unavailable' }] })
    const unavailable = line(await getCart(), 'nft_006-1of10')
    expect(unavailable.unitPrice).toBeNull()
    expect(unavailable.issues.map((i) => i.code)).toEqual(['EDITION_UNAVAILABLE'])
  })
})

describe('coupons (CART-5, CART-6)', () => {
  it('applies a coupon after trimming and uppercasing', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of10', 1)

    expect((await applyCoupon('  kurio10 ')).couponCode).toBe('KURIO10')
  })

  it('answers COUPON_INVALID, COUPON_EXPIRED and COUPON_MIN_SUBTOTAL with details', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of50', 1)

    await expect(applyCoupon('NAOEXISTE')).rejects.toMatchObject({
      status: 400,
      code: 'COUPON_INVALID',
    })
    await expect(applyCoupon('EXPIRED20')).rejects.toMatchObject({
      status: 400,
      code: 'COUPON_EXPIRED',
    })
    await expect(applyCoupon('MINT15')).rejects.toMatchObject({
      status: 400,
      code: 'COUPON_MIN_SUBTOTAL',
      details: { minSubtotal: '1.0' },
    })
    await patch((await getCart()).items[0]?.id ?? '', 3)
    expect((await applyCoupon('MINT15')).couponCode).toBe('MINT15')
  })

  it('rejects codes shorter than 3 characters as VALIDATION_ERROR', async () => {
    identity.asGuest()

    await expect(applyCoupon('ab')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' })
  })

  it('removes the coupon idempotently, bumping the version only once', async () => {
    identity.asGuest()
    await applyCoupon('KURIO10')
    const first = await request(CartSchema, { method: 'DELETE', url: '/cart/coupon' })
    const second = await request(CartSchema, { method: 'DELETE', url: '/cart/coupon' })

    expect(first).toMatchObject({ couponCode: null, version: 2 })
    expect(second.version).toBe(2)
  })
})

describe('POST /cart/merge (CART-7)', () => {
  it('moves guest lines into the user cart, deletes the guest cart and is idempotent', async () => {
    identity.asGuest()
    await add('nft_001', 'nft_001-1of10', 2)
    await applyCoupon('KURIO10')
    identity.loginAs('a')

    const result = await merge({ 'X-Guest-Id': GUEST_ID })

    expect(result.adjustments).toEqual([])
    expect(result.cart.owner).toEqual({ type: 'user', id: 'usr_a' })
    expect(result.cart).toMatchObject({ itemCount: 2, couponCode: 'KURIO10' })
    expect(app.db.read().carts[`guest:${GUEST_ID}`]).toBeUndefined()
    const again = await merge({ 'X-Guest-Id': GUEST_ID })
    expect(again.adjustments).toEqual([])
    expect(again.cart.itemCount).toBe(2)
  })

  it('sums with existing lines and reports CLAMPED_TO_STOCK', async () => {
    identity.asGuest()
    await add('nft_006', 'nft_006-1of10', 2)
    identity.loginAs('b')

    const result = await merge({ 'X-Guest-Id': GUEST_ID })

    expect(result.adjustments).toEqual([
      { itemId: 'ci_b_0001', requested: 3, applied: 2, reason: 'CLAMPED_TO_STOCK' },
    ])
    expect(line(result.cart, 'nft_006-1of10').quantity).toBe(2)
  })

  it('reports CLAMPED_TO_MAX_PER_ORDER and keeps the user coupon', async () => {
    identity.loginAs('a')
    await add('nft_001', 'nft_001-1of50', 5)
    await applyCoupon('KURIO10')
    identity.asGuest()
    await add('nft_001', 'nft_001-1of50', 8)
    await applyCoupon('MINT15')
    identity.loginAs('a')

    const result = await merge({ 'X-Guest-Id': GUEST_ID })

    expect(result.adjustments).toEqual([
      expect.objectContaining({ requested: 13, applied: 10, reason: 'CLAMPED_TO_MAX_PER_ORDER' }),
    ])
    expect(result.cart.couponCode).toBe('KURIO10')
  })

  it('reports OUT_OF_STOCK and does not create the line', async () => {
    identity.asGuest()
    const guestItemId = line(await add('nft_001', 'nft_001-1of10', 2), 'nft_001-1of10').id
    app.control.patchNft('nft_001', { editions: [{ id: 'nft_001-1of10', available: 0 }] })
    identity.loginAs('a')
    const sequenceBefore = app.db.read().seq.ci

    const result = await merge({ 'X-Guest-Id': GUEST_ID })

    expect(result.cart.items).toEqual([])
    expect(result.adjustments).toEqual([
      { itemId: guestItemId, requested: 2, applied: 0, reason: 'OUT_OF_STOCK' },
    ])
    // Nenhuma linha foi criada, então nenhum id `ci_` novo é consumido.
    expect(app.db.read().seq.ci).toBe(sequenceBefore)
  })

  it('is a no-op without a guest cart or header, and validates credentials', async () => {
    identity.loginAs('a')

    expect((await merge()).adjustments).toEqual([])
    expect((await merge({ 'X-Guest-Id': OTHER_GUEST_ID })).cart.version).toBe(0)
    await expect(merge({ 'X-Guest-Id': 'xx' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
    identity.asGuest()
    await expect(merge()).rejects.toMatchObject({ status: 401 })
  })
})
