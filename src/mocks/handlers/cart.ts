import {
  AddCartItemRequestSchema,
  ApplyCouponRequestSchema,
  CartSchema,
  MergeResultSchema,
  UpdateCartItemRequestSchema,
  type MergeAdjustment,
} from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { cartView } from '@/mocks/domain/cart'
import {
  addItem,
  applyCoupon,
  mergeGuestCart,
  removeCoupon,
  removeItem,
  updateQuantity,
} from '@/mocks/domain/cart-mutations'
import { httpError } from '@/mocks/util/http-error'
import { fieldError } from '@/mocks/util/field-errors'
import { parseBody, route, type RouteContext } from './route'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function ownerKeyOf(ctx: RouteContext): string {
  const key = ctx.auth.owner?.key
  if (!key) throw httpError.unauthorized()
  return key
}

/** CART-1..CART-7 (contracts §4.4). Toda mutação incrementa `Cart.version`. */
export function cartHandlers(app: MockApp) {
  const { db } = app
  const nowIso = (ctx: RouteContext): string => new Date(ctx.nowMs).toISOString()
  const view = (ctx: RouteContext, key: string) => cartView(db.read(), key, ctx.nowMs)

  return [
    route(app, 'get', '/cart', 'CART-1', (ctx) => ({ body: view(ctx, ownerKeyOf(ctx)) }), {
      auth: 'G',
      schema: CartSchema,
    }),

    route(
      app,
      'post',
      '/cart/items',
      'CART-2',
      async (ctx) => {
        const key = ownerKeyOf(ctx)
        const body = parseBody(AddCartItemRequestSchema, await ctx.json())
        db.transaction((draft) => {
          addItem(draft, key, body, nowIso(ctx))
        })
        return { body: view(ctx, key) }
      },
      { auth: 'G', schema: CartSchema },
    ),

    route(
      app,
      'patch',
      '/cart/items/:itemId',
      'CART-3',
      async (ctx) => {
        const key = ownerKeyOf(ctx)
        const body = parseBody(UpdateCartItemRequestSchema, await ctx.json())
        db.transaction((draft) => {
          updateQuantity(draft, key, ctx.param('itemId'), body.quantity, nowIso(ctx))
        })
        return { body: view(ctx, key) }
      },
      { auth: 'G', schema: CartSchema },
    ),

    route(
      app,
      'delete',
      '/cart/items/:itemId',
      'CART-4',
      (ctx) => {
        const key = ownerKeyOf(ctx)
        db.transaction((draft) => {
          removeItem(draft, key, ctx.param('itemId'), nowIso(ctx))
        })
        return { body: view(ctx, key) }
      },
      { auth: 'G', schema: CartSchema },
    ),

    route(
      app,
      'put',
      '/cart/coupon',
      'CART-5',
      async (ctx) => {
        const key = ownerKeyOf(ctx)
        const body = parseBody(ApplyCouponRequestSchema, await ctx.json())
        db.transaction((draft) => {
          applyCoupon(draft, key, body.code, ctx.nowMs)
        })
        return { body: view(ctx, key) }
      },
      { auth: 'G', schema: CartSchema },
    ),

    route(
      app,
      'delete',
      '/cart/coupon',
      'CART-6',
      (ctx) => {
        const key = ownerKeyOf(ctx)
        db.transaction((draft) => {
          removeCoupon(draft, key, nowIso(ctx))
        })
        return { body: view(ctx, key) }
      },
      { auth: 'G', schema: CartSchema },
    ),

    route(
      app,
      'post',
      '/cart/merge',
      'CART-7',
      (ctx) => {
        const key = ownerKeyOf(ctx)
        const guestId = ctx.auth.guestId
        if (guestId !== null && !UUID_V4.test(guestId)) {
          throw httpError.badRequest('VALIDATION_ERROR', {
            fieldErrors: { 'X-Guest-Id': [fieldError('INVALID_FORMAT')] },
          })
        }
        const adjustments: MergeAdjustment[] =
          guestId === null
            ? []
            : db.transaction((draft) => mergeGuestCart(draft, key, `guest:${guestId}`, nowIso(ctx)))
        return { body: { cart: view(ctx, key), adjustments } }
      },
      { auth: 'A', schema: MergeResultSchema },
    ),
  ]
}
