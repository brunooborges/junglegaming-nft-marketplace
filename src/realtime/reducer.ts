import type { QueryClient, QueryFilters, QueryKey } from '@tanstack/react-query'
import * as z from 'zod'
import {
  CartSchema,
  OrderStatusSchema,
  type AppEvent,
  type DeclineReason,
  type Highlights,
  type NftDetail,
  type NftListPage,
  type NftUpdatedEvent,
  type Order,
  type OrderUpdatedEvent,
  type RelatedNfts,
  type WalletConnection,
  type WalletDisconnectedEvent,
} from '@/contracts'
import { format, parse } from '@/lib/money'
import { qk } from '@/lib/query-keys'
import type { Announcement, Announcer } from './announce'
import type { EventGuard } from './event-guard'
import { patchDetail, patchHighlights, patchPage, patchRelated } from './nft-patch'

/**
 * Redutor de eventos sobre o Query cache (ARCHITECTURE.md §7 "Efeitos de eventos" e §11). Recebe só
 * eventos já validados, sem duplicata e endereçados ao usuário atual (isso é do controlador). Aqui:
 * guarda de versão por recurso, patch de cada cópia em cache, invalidações derivadas e avisos.
 */

export interface ReducerDeps {
  queryClient: QueryClient
  guard: EventGuard
  announce: Announcer
}

const DECLINE_REASONS: Record<DeclineReason, string> = {
  insufficient_funds: 'saldo insuficiente',
  signature_rejected: 'assinatura rejeitada',
  risk_declined: 'reprovado pela análise de risco',
}

/** Chaves de versão do guarda: `nft:` é público; as demais são privadas e caem na troca de identidade. */
const NFT_VERSION_PREFIX = 'nft:'
export const isPrivateVersionKey = (key: string): boolean => !key.startsWith(NFT_VERSION_PREFIX)

const formatEth = (price: string): string => `${format(parse(price))} ETH`

/** Aplica `patch` a cada cópia em cache que casa com `filters`; `true` se alguma mudou. */
function patchQueries<T>(
  queryClient: QueryClient,
  filters: QueryFilters,
  patch: (data: T) => T,
): boolean {
  let changed = false
  for (const [key, data] of queryClient.getQueriesData<T>(filters)) {
    if (data === undefined) continue
    const next = patch(data)
    if (next === data) continue
    queryClient.setQueryData(key, next)
    changed = true
  }
  return changed
}

const hasObserver = (queryClient: QueryClient, queryKey: QueryKey): boolean =>
  queryClient.getQueryCache().find({ queryKey, exact: true })?.isActive() ?? false

// ---- nft.updated

function nftAnnouncement(detail: NftDetail, event: NftUpdatedEvent): Announcement | null {
  const priceChanged = event.payload.changed.includes('price')
  const availabilityChanged = event.payload.changed.includes('availability')
  const id = `nft:${detail.id}:${String(event.version)}`
  const from = formatEth(event.payload.price)
  if (priceChanged && availabilityChanged) {
    const message = `O preço e a disponibilidade de "${detail.name}" mudaram, agora a partir de ${from}.`
    return { id, message, tone: 'info' }
  }
  if (priceChanged) {
    return {
      id,
      message: `O preço de "${detail.name}" mudou, agora a partir de ${from}.`,
      tone: 'info',
    }
  }
  if (availabilityChanged) {
    return { id, message: `A disponibilidade de "${detail.name}" mudou.`, tone: 'info' }
  }
  return null
}

const isCartKey = (key: QueryKey): boolean =>
  key.length === 3 && (key[0] === 'user' || key[0] === 'guest') && key[2] === 'cart'

/** Carrinho e cotações do dono ficam velhos se o carrinho tem o NFT numa versão anterior ao evento. */
function invalidateCartsWithNft(queryClient: QueryClient, nftId: string, version: number): void {
  const carts = queryClient
    .getQueryCache()
    .findAll({ predicate: (query) => isCartKey(query.queryKey) })
  for (const query of carts) {
    const parsed = CartSchema.safeParse(query.state.data)
    if (!parsed.success) continue
    const isStale = parsed.data.items.some(
      (item) => item.nftId === nftId && item.nft.version < version,
    )
    if (!isStale) continue
    const [scope, ownerId] = query.queryKey
    void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true })
    void queryClient.invalidateQueries({ queryKey: [scope, ownerId, 'quote'] })
  }
}

function applyNftUpdated(
  { queryClient, guard, announce }: ReducerDeps,
  event: NftUpdatedEvent,
): void {
  const id = event.resource.id
  if (!guard.acceptVersion(`${NFT_VERSION_PREFIX}${id}`, event.version)) return

  const detailKey = qk.nft.detail(id)
  const isViewed = hasObserver(queryClient, detailKey)
  const before = queryClient.getQueryData<NftDetail>(detailKey)
  const detailPatched = patchQueries<NftDetail>(
    queryClient,
    { queryKey: detailKey, exact: true },
    (detail) => patchDetail(detail, event),
  )
  const listsPatched = patchQueries<NftListPage>(
    queryClient,
    { queryKey: qk.catalog.lists() },
    (page) => patchPage(page, event),
  )
  const highlightsPatched = patchQueries<Highlights>(
    queryClient,
    { queryKey: qk.catalog.highlights(), exact: true },
    (highlights) => patchHighlights(highlights, event),
  )
  patchQueries<RelatedNfts>(
    queryClient,
    {
      queryKey: qk.nft.all(),
      predicate: (query) => query.queryKey.length === 3 && query.queryKey[2] === 'related',
    },
    (related) => patchRelated(related, event),
  )

  // O item pode ter mudado de posição ou de filtro: as listas se atualizam no próximo uso, sem refetch agora.
  if (listsPatched) {
    void queryClient.invalidateQueries({ queryKey: qk.catalog.lists(), refetchType: 'none' })
  }
  if (highlightsPatched) {
    void queryClient.invalidateQueries({ queryKey: qk.catalog.highlights(), refetchType: 'none' })
  }
  invalidateCartsWithNft(queryClient, id, event.version)

  if (isViewed && detailPatched && before !== undefined) {
    const announcement = nftAnnouncement(before, event)
    if (announcement !== null) announce(announcement)
  }
}

// ---- order.updated

const StatusOnlySchema = z.object({ status: OrderStatusSchema })

export function isPendingOrder(data: unknown): boolean {
  const parsed = StatusOnlySchema.safeParse(data)
  return parsed.success && parsed.data.status === 'pending'
}

/** `['user', U, 'orders', { status, txHash }]` (listas), por oposição a `[..., 'orders', id]`. */
export const isOrderListKey = (key: QueryKey, userId: string): boolean =>
  key.length === 4 &&
  key[0] === 'user' &&
  key[1] === userId &&
  key[2] === 'orders' &&
  typeof key[3] === 'object'

function orderAnnouncement(event: OrderUpdatedEvent): Announcement {
  const { status, declineReason } = event.payload
  const id = `order:${event.resource.id}:${status}`
  if (status === 'confirmed') return { id, message: 'Seu pedido foi confirmado.', tone: 'success' }
  const reason = declineReason === null ? '' : `: ${DECLINE_REASONS[declineReason]}`
  return { id, message: `Seu pedido foi recusado${reason}.`, tone: 'error' }
}

function applyOrderUpdated(
  { queryClient, guard, announce }: ReducerDeps,
  event: OrderUpdatedEvent,
  userId: string,
): void {
  const id = event.resource.id
  if (!guard.acceptVersion(`order:${id}`, event.version)) return
  const { status, updatedAt, declineReason, receipt } = event.payload

  patchQueries<Order>(
    queryClient,
    { queryKey: qk.orders.detail(userId, id), exact: true },
    (order) =>
      order.version >= event.version
        ? order
        : {
            ...order,
            status,
            updatedAt,
            declineReason,
            receipt,
            version: event.version,
            settledAt: status === 'pending' ? null : updatedAt,
          },
  )
  if (status === 'pending') return

  // Terminal: o carrinho (os itens comprados saem dele), as cotações e as listas de pedidos ficaram velhos.
  void queryClient.invalidateQueries({ queryKey: qk.cart(qk.owner.user(userId)), exact: true })
  void queryClient.invalidateQueries({ queryKey: [...qk.owner.user(userId), 'quote'] })
  void queryClient.invalidateQueries({
    predicate: (query) => isOrderListKey(query.queryKey, userId),
  })
  announce(orderAnnouncement(event))
}

// ---- wallet.disconnected

function applyWalletDisconnected(
  { queryClient, guard }: ReducerDeps,
  event: WalletDisconnectedEvent,
  userId: string,
): void {
  const id = event.resource.id
  if (!guard.acceptVersion(`wallet-connection:${id}`, event.version)) return
  const { reason, disconnectedAt } = event.payload
  patchQueries<WalletConnection>(
    queryClient,
    { queryKey: qk.walletConnection(userId, id), exact: true },
    (connection) =>
      connection.version >= event.version
        ? connection
        : {
            ...connection,
            status: 'disconnected',
            disconnectReason: reason,
            disconnectedAt,
            version: event.version,
          },
  )
}

/** O evento já foi validado, deduplicado e conferido com a sessão (`event.userId` é o usuário atual). */
export function applyEvent(deps: ReducerDeps, event: AppEvent): void {
  switch (event.type) {
    case 'nft.updated':
      applyNftUpdated(deps, event)
      return
    case 'order.updated':
      if (event.userId !== null) applyOrderUpdated(deps, event, event.userId)
      return
    case 'wallet.disconnected':
      if (event.userId !== null) applyWalletDisconnected(deps, event, event.userId)
      return
  }
}
