import type { QueryClient, QueryFilters, QueryKey } from '@tanstack/react-query'
import {
  CartSchema,
  type AppEvent,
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
import { DECLINE_REASON_FRAGMENTS } from '@/lib/labels'
import { format, parse } from '@/lib/money'
import { qk } from '@/lib/query-keys'
import type { Announcement, Announcer } from './announce'
import type { EventGuard } from './event-guard'
import { patchDetail, patchHighlights, patchPage, patchRelated } from './nft-patch'
import { invalidateAfterTerminalOrder } from './order-cache'

export interface ReducerDeps {
  queryClient: QueryClient
  guard: EventGuard
  announce: Announcer
}

const NFT_VERSION_PREFIX = 'nft:'
export const isPrivateVersionKey = (key: string): boolean => !key.startsWith(NFT_VERSION_PREFIX)

const formatEth = (price: string): string => `${format(parse(price))} ETH`

function patchQueries<T>(
  queryClient: QueryClient,
  filters: QueryFilters,
  patch: (data: T) => T,
): boolean {
  let changed = false
  for (const query of queryClient.getQueryCache().findAll(filters)) {
    const data = query.state.data as T | undefined
    if (data === undefined) continue
    const next = patch(data)
    if (next !== data) {
      queryClient.setQueryData(query.queryKey, next)
      changed = true
    }
    if (query.state.fetchStatus === 'fetching') {
      void queryClient.invalidateQueries({
        queryKey: query.queryKey,
        exact: true,
        refetchType: 'all',
      })
    }
  }
  return changed
}

const hasObserver = (queryClient: QueryClient, queryKey: QueryKey): boolean =>
  queryClient.getQueryCache().find({ queryKey, exact: true })?.isActive() ?? false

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

function orderAnnouncement(event: OrderUpdatedEvent): Announcement {
  const { status, declineReason } = event.payload
  const id = `order:${event.resource.id}:${status}`
  if (status === 'confirmed') return { id, message: 'Seu pedido foi confirmado.', tone: 'success' }
  const reason = declineReason === null ? '' : `: ${DECLINE_REASON_FRAGMENTS[declineReason]}`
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

  invalidateAfterTerminalOrder(queryClient, userId)
  announce(orderAnnouncement(event))
}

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
