import type { Order, WalletConnection } from '@/contracts'
import type { EmitChange } from '@/mocks/db/store'
import type { ConnectionRecord, MockDbState, NftRecord, SettleOutcome } from '@/mocks/db/types'
import { blockNumberFor, explorerPathFor } from './receipt'
import { getOwn } from '@/mocks/util/own'

/**
 * Liquidação de pedido (contracts §4.7) e queda de conexão, sobre o rascunho da transação.
 * Estados terminais nunca mudam: o chamador garante que o pedido está `pending`.
 */

function releaseStock(draft: MockDbState, order: Order, emit: EmitChange): void {
  const touched = new Map<string, NftRecord>()
  for (const item of order.items) {
    const nft = getOwn(draft.nfts, item.nftId)
    const edition = nft?.editions.find((candidate) => candidate.id === item.editionId)
    if (!nft || !edition) continue
    if (!touched.has(nft.id)) touched.set(nft.id, structuredClone(nft))
    edition.available += item.quantity
  }
  for (const [nftId, before] of touched) {
    const after = getOwn(draft.nfts, nftId)
    if (!after) continue
    after.version += 1
    emit({ kind: 'nft', id: nftId, version: after.version, reason: 'released', before, after })
  }
}

/** Confirmada: tira do carrinho só o comprado; recusada: carrinho intacto. Ambas destravam. */
function updateCart(draft: MockDbState, order: Order, confirmed: boolean, nowIso: string): void {
  const cart = getOwn(draft.carts, `user:${order.userId}`)
  if (!cart) return
  const purchased = new Map(order.items.map((item) => [item.cartItemId, item.quantity]))
  cart.items = cart.items.flatMap((line) => {
    if (line.lockedByOrderId !== order.id) return [line]
    const remaining = confirmed ? line.quantity - (purchased.get(line.id) ?? 0) : line.quantity
    return remaining > 0 ? [{ ...line, quantity: remaining, lockedByOrderId: null }] : []
  })
  cart.version += 1
  cart.updatedAt = nowIso
}

/** Liquida `orderId` no instante `atMs`; devolve o pedido atualizado. */
export function settleOrderInDraft(
  draft: MockDbState,
  orderId: string,
  outcome: SettleOutcome,
  atMs: number,
  emit: EmitChange,
): Order {
  const record = getOwn(draft.orders, orderId)
  if (!record) throw new Error(`pedido inexistente: ${orderId}`)
  const before = structuredClone(record.order)
  const settledAt = new Date(atMs).toISOString()
  const confirmed = outcome.status === 'confirmed'

  record.order = {
    ...record.order,
    status: outcome.status,
    version: 2,
    updatedAt: settledAt,
    settledAt,
    declineReason: outcome.status === 'declined' ? outcome.reason : null,
    receipt: confirmed
      ? {
          txHash: record.txHash,
          explorerPath: explorerPathFor(record.txHash),
          blockNumber: blockNumberFor(record.txHash),
          confirmedAt: settledAt,
        }
      : null,
  }
  record.settleAtMs = null
  if (!confirmed) releaseStock(draft, record.order, emit)
  updateCart(draft, record.order, confirmed, settledAt)

  emit({
    kind: 'order',
    id: orderId,
    userId: record.order.userId,
    version: 2,
    status: outcome.status,
    before,
    after: record.order,
  })
  return record.order
}

/** A conexão sem os campos internos (`userId`, `dropAtMs`). */
export function publicConnection(record: ConnectionRecord): WalletConnection {
  return {
    id: record.id,
    walletId: record.walletId,
    walletKey: record.walletKey,
    address: record.address,
    network: record.network,
    status: record.status,
    disconnectReason: record.disconnectReason,
    connectedAt: record.connectedAt,
    disconnectedAt: record.disconnectedAt,
    version: record.version,
  }
}

/** Derruba a conexão (provedor ou timeout): `version++`, emite `wallet.disconnected` (O1). */
export function dropConnectionInDraft(
  draft: MockDbState,
  connectionId: string,
  reason: 'provider' | 'timeout',
  atMs: number,
  emit: EmitChange,
): void {
  const connection = getOwn(draft.connections, connectionId)
  if (!connection || connection.status === 'disconnected') return
  const disconnectedAt = new Date(atMs).toISOString()
  connection.status = 'disconnected'
  connection.disconnectReason = reason
  connection.disconnectedAt = disconnectedAt
  connection.dropAtMs = null
  connection.version += 1
  emit({
    kind: 'wallet-connection',
    id: connection.id,
    userId: connection.userId,
    version: connection.version,
    reason,
    disconnectedAt,
    connection: publicConnection(connection),
  })
}
