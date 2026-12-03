import type { CreateOrderRequest, Order, Quote, QuoteIssue } from '@/contracts'
import { IDEMPOTENCY_TTL_MS, SETTLE_DELAY_MS } from '@/mocks/config'
import type { MockApp } from '@/mocks/app'
import type { MockDbState, NftRecord, OrderRecord, QuoteRecord } from '@/mocks/db/types'
import { floorToDecimals, toPriceString } from '@/mocks/util/money-round'
import { fieldError } from '@/mocks/util/field-errors'
import { MockHttpError, httpError } from '@/mocks/util/http-error'
import { nextId, peekNextId } from '@/mocks/util/sequence-ids'
import { parse } from '@/lib/money'
import { findEditionOf } from './cart'
import { normalizeCollector } from './order-body'
import { txHashFor } from './receipt'
import { calculateQuote, storeQuote } from './quotes'
import { diffQuotes } from './quote-hash'
import { mismatchedItemIds } from './quote-engine'
import { resolveWalletSelection, type ResolvedWallet } from './wallet-selection'
import { getOwn } from '@/mocks/util/own'

/** ORD-1, verificações 4 a 12 de contracts §5.2 (rodam sob o lock: atômicos). */

export interface CreateOrderInput {
  app: MockApp
  userId: string
  idempotencyKey: string
  bodyHash: string
  body: CreateOrderRequest
  nowMs: number
}

function loadQuote(
  state: MockDbState,
  userId: string,
  body: CreateOrderRequest,
  wallet: ResolvedWallet,
): QuoteRecord {
  const record = getOwn(state.quotes, body.quoteId)
  if (!record) throw httpError.notFound('QUOTE_NOT_FOUND')
  if (record.userId !== userId) throw httpError.forbidden('QUOTE_FORBIDDEN')
  if (record.quote.walletKey !== wallet.walletKey || record.quote.network !== body.network) {
    throw httpError.badRequest('QUOTE_PARAMS_MISMATCH')
  }
  return record
}

function assertConnection(
  state: MockDbState,
  userId: string,
  connectionId: string,
  wallet: ResolvedWallet,
): void {
  const connection = getOwn(state.connections, connectionId)
  if (connection?.userId !== userId || connection.walletKey !== wallet.walletKey) {
    throw httpError.notFound('CONNECTION_NOT_FOUND')
  }
  if (connection.status !== 'connected') throw httpError.conflict('WALLET_DISCONNECTED')
}

function assertChain(quote: Quote, body: CreateOrderRequest, wallet: ResolvedWallet): void {
  const itemIds = mismatchedItemIds(quote, body.network)
  if (wallet.network !== body.network || itemIds.length > 0) {
    throw httpError.conflict('CHAIN_MISMATCH', {
      details: { network: body.network, walletNetwork: wallet.network, itemIds },
    })
  }
}

/** `price-changed` e `edition-sold-out` mutam o catálogo ao entrar na verificação 10. */
function applyOneShots(app: MockApp, quote: Quote): void {
  const first = quote.lines[0]
  if (!first) return
  const priceChanged = app.scenarios.consumeOneShot('price-changed')
  const soldOut = app.scenarios.consumeOneShot('edition-sold-out')
  if (!priceChanged && !soldOut) return
  app.db.transaction((draft, emit) => {
    const found = findEditionOf(draft, first.nftId, first.editionId)
    if (!found) return
    const before = structuredClone(found.nft)
    if (priceChanged && found.edition.price !== null) {
      const raised = floorToDecimals((parse(found.edition.price) * 110n) / 100n, 4)
      found.edition.price = toPriceString(raised)
    }
    if (soldOut) found.edition.available = 0
    found.nft.version += 1
    emit({
      kind: 'nft',
      id: found.nft.id,
      version: found.nft.version,
      reason: priceChanged ? 'price_changed' : 'availability_changed',
      before,
      after: found.nft,
    })
  })
}

function blockingIssues(quote: Pick<Quote, 'issues' | 'lines'>): QuoteIssue[] {
  const all = [...quote.issues, ...quote.lines.flatMap((line) => line.issues)]
  return all.filter((issue) => issue.severity === 'blocking')
}

/** Verificação 10: recalcula; hash diferente → 409 QUOTE_STALE com a nova cotação persistida. */
async function recompute(
  input: CreateOrderInput,
  stored: Quote,
  wallet: ResolvedWallet,
): Promise<Quote> {
  const { app, userId, body, nowMs } = input
  const calculated = await calculateQuote({
    state: app.db.read(),
    ownerKey: stored.ownerKey,
    requestedNetwork: body.network,
    wallet,
    nowMs,
  })
  if (calculated.hash === stored.hash) return { ...stored, ...calculated }
  const fresh = app.db.transaction((draft) => storeQuote(draft, calculated, userId, nowMs))
  throw httpError.conflict('QUOTE_STALE', {
    details: { quote: fresh, changes: diffQuotes(stored, fresh) },
  })
}

function buildOrder(
  input: CreateOrderInput,
  quote: Quote,
  wallet: ResolvedWallet,
  id: string,
): Order {
  const { body, nowMs, userId } = input
  const at = new Date(nowMs).toISOString()
  const applied = quote.coupon?.status === 'applied'
  return {
    id,
    userId,
    status: 'pending',
    version: 1,
    quoteId: quote.id,
    network: body.network,
    wallet: { ...wallet.snapshot, address: wallet.address },
    collector: normalizeCollector({ ...body.collector }) as Order['collector'],
    items: quote.lines.map((line) => ({
      cartItemId: line.itemId,
      nftId: line.nftId,
      editionId: line.editionId,
      name: line.name,
      editionLabel: line.editionLabel,
      image: line.image,
      chain: line.chain,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
    subtotal: quote.subtotal,
    discount: quote.discount,
    networkFee: quote.networkFee,
    total: quote.total,
    coupon: quote.coupon && applied ? { code: quote.coupon.code, discount: quote.discount } : null,
    createdAt: at,
    updatedAt: at,
    settledAt: null,
    declineReason: null,
    receipt: null,
  }
}

/** Verificação 12: reserva estoque, trava as linhas, grava a chave e o pedido. */
function commit(input: CreateOrderInput, order: Order, txHash: string): void {
  const { app, userId, idempotencyKey, bodyHash, nowMs } = input
  const declined = app.scenarios.isActive('payment-declined')
  const pendingLong = app.scenarios.isActive('payment-pending-long')
  app.db.transaction((draft, emit) => {
    if (nextId(draft, 'ord') !== order.id) throw new Error('sequência de pedidos inconsistente')
    const touched = new Map<string, NftRecord>()
    for (const item of order.items) {
      const found = findEditionOf(draft, item.nftId, item.editionId)
      if (!found) continue
      if (!touched.has(found.nft.id)) touched.set(found.nft.id, structuredClone(found.nft))
      found.edition.available -= item.quantity
    }
    for (const [nftId, before] of touched) {
      const after = getOwn(draft.nfts, nftId)
      if (!after) continue
      after.version += 1
      emit({ kind: 'nft', id: nftId, version: after.version, reason: 'reserved', before, after })
    }
    const cart = getOwn(draft.carts, `user:${userId}`)
    if (cart) {
      const lockedIds = new Set(order.items.map((item) => item.cartItemId))
      for (const line of cart.items) if (lockedIds.has(line.id)) line.lockedByOrderId = order.id
      cart.version += 1
      cart.updatedAt = order.createdAt
    }
    const record: OrderRecord = {
      order,
      settleAtMs: pendingLong ? null : nowMs + SETTLE_DELAY_MS,
      outcome: declined
        ? { status: 'declined', reason: 'insufficient_funds' }
        : { status: 'confirmed' },
      connectionId: input.body.connectionId,
      txHash,
    }
    draft.orders[order.id] = record
    draft.idempotency[`${userId}:${idempotencyKey}`] = {
      bodyHash,
      orderId: order.id,
      expiresAtMs: nowMs + IDEMPOTENCY_TTL_MS,
    }
  })
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const { app, userId, body, nowMs } = input
  const state = app.db.read()
  if (!state.referralCodes.includes(body.collector.referralCode)) {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { 'collector.referralCode': [fieldError('REFERRAL_CODE_INVALID')] },
    })
  }
  const wallet = resolveWalletSelection(state, userId, body.wallet)
  const record = loadQuote(state, userId, body, wallet)
  assertConnection(state, userId, body.connectionId, wallet)
  if (nowMs >= record.expiresAtMs) throw httpError.conflict('QUOTE_EXPIRED')
  assertChain(record.quote, body, wallet)

  applyOneShots(app, record.quote)
  const quote = await recompute(input, record.quote, wallet)
  const blocking = blockingIssues(quote)
  if (blocking.length > 0) {
    throw new MockHttpError(409, 'QUOTE_NOT_PURCHASABLE', { details: { issues: blocking } })
  }

  const id = peekNextId(app.db.read(), 'ord')
  const order = buildOrder(input, quote, wallet, id)
  commit(input, order, await txHashFor(id))
  return order
}
