import {
  CreateOrderRequestSchema,
  OrderListQuerySchema,
  OrderListSchema,
  OrderSchema,
} from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { TIMEOUT_LATENCY_MS } from '@/mocks/config'
import { bodyHashOf } from '@/mocks/domain/order-body'
import { createOrder } from '@/mocks/domain/orders-create'
import { REPORT_INPUT, fieldErrorsFromZod } from '@/mocks/util/field-errors'
import { httpError } from '@/mocks/util/http-error'
import { parseBody, route, type RouteContext } from './route'
import { getOwn } from '@/mocks/util/own'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function userIdOf(ctx: RouteContext): string {
  const id = ctx.auth.user?.id
  if (!id) throw httpError.unauthorized()
  return id
}

/** Verificação 2: `Idempotency-Key` presente e uuid v4. */
function idempotencyKeyOf(ctx: RouteContext): string {
  const key = ctx.request.headers.get('Idempotency-Key')
  if (key === null || key.trim() === '') throw httpError.badRequest('IDEMPOTENCY_KEY_MISSING')
  if (!UUID_V4.test(key)) throw httpError.badRequest('IDEMPOTENCY_KEY_INVALID')
  return key
}

/** ORD-1..ORD-3 (contracts §4.7 e §5.2). */
export function orderHandlers(app: MockApp) {
  const { db, scenarios } = app

  return [
    route(
      app,
      'post',
      '/orders',
      'ORD-1',
      async (ctx) => {
        const userId = userIdOf(ctx)
        // Verificação 1 (cenário): a 1ª criação expira a sessão e responde 401, sem criar nada.
        if (scenarios.consumeOneShot('session-expire-on-checkout')) {
          app.control.expireSessions(userId)
          throw httpError.unauthorized('SESSION_EXPIRED')
        }
        const key = idempotencyKeyOf(ctx)
        const raw = await ctx.json()
        const bodyHash = await bodyHashOf(raw)

        // Verificação 3: busca (userId, chave).
        const known = getOwn(db.read().idempotency, `${userId}:${key}`)
        if (known && known.expiresAtMs > ctx.nowMs) {
          if (known.bodyHash !== bodyHash) throw httpError.conflict('IDEMPOTENCY_KEY_REUSED')
          const existing = getOwn(db.read().orders, known.orderId)
          if (existing) {
            return { status: 200, body: existing.order, headers: { 'Idempotent-Replayed': 'true' } }
          }
        }

        const body = parseBody(CreateOrderRequestSchema, raw)
        const order = await createOrder({
          app,
          userId,
          idempotencyKey: key,
          bodyHash,
          body,
          nowMs: ctx.nowMs,
        })
        const settleAt = getOwn(db.read().orders, order.id)?.settleAtMs
        if (settleAt !== null && settleAt !== undefined) app.schedule(settleAt)
        const postDelayMs = scenarios.claimFirstCreation(`${userId}:${key}`)
          ? TIMEOUT_LATENCY_MS
          : undefined
        return { status: 201, body: order, ...(postDelayMs === undefined ? {} : { postDelayMs }) }
      },
      { auth: 'A', schema: OrderSchema },
    ),

    route(
      app,
      'get',
      '/orders/:orderId',
      'ORD-2',
      (ctx) => {
        const userId = userIdOf(ctx)
        const record = getOwn(db.read().orders, ctx.param('orderId'))
        if (!record) throw httpError.notFound('ORDER_NOT_FOUND')
        if (record.order.userId !== userId) throw httpError.forbidden('ORDER_FORBIDDEN')
        return { body: record.order }
      },
      { auth: 'A', schema: OrderSchema },
    ),

    route(
      app,
      'get',
      '/orders',
      'ORD-3',
      (ctx) => {
        const userId = userIdOf(ctx)
        const parsed = OrderListQuerySchema.safeParse(
          Object.fromEntries(ctx.url.searchParams),
          REPORT_INPUT,
        )
        if (!parsed.success) {
          throw httpError.badRequest('VALIDATION_ERROR', {
            fieldErrors: fieldErrorsFromZod(parsed.error),
          })
        }
        const { status, txHash, limit } = parsed.data
        const items = Object.values(db.read().orders)
          .map((record) => record.order)
          .filter((order) => order.userId === userId)
          .filter((order) => status === undefined || order.status === status)
          .filter(
            (order) =>
              txHash === undefined || order.receipt?.txHash.toLowerCase() === txHash.toLowerCase(),
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
          .slice(0, limit)
        return { body: { items } }
      },
      { auth: 'A', schema: OrderListSchema },
    ),
  ]
}
