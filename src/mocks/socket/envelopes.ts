import type {
  AppEvent,
  NftUpdatedEvent,
  OrderUpdatedEvent,
  WalletDisconnectedEvent,
} from '@/contracts'
import { uuid } from '@/lib/ids'
import type {
  DbChange,
  NftChange,
  NftChangeReason,
  OrderChange,
  WalletConnectionChange,
} from '@/mocks/db/changes'
import type { NftRecord } from '@/mocks/db/types'
import { editionView, listingPrice, nftStatus, totalAvailable } from '@/mocks/domain/editions'

/**
 * `DbChange` → envelope do contrato (docs/contracts.md §6). `version` é a do recurso APÓS a mudança
 * (o mesmo contador do REST); `eventId` é um uuid v4 novo a cada envelope e `occurredAt` usa o
 * relógio da página (`Date`), de modo que `page.clock` controla o carimbo.
 */

type NftPayload = NftUpdatedEvent['payload']
type EditionPayload = NftPayload['editions'][number]

function editionPayload(nft: NftRecord): EditionPayload[] {
  return nft.editions.map((edition) => {
    const view = editionView(edition)
    return {
      id: view.id,
      price: view.price,
      available: view.available,
      status: view.status,
      unavailableReason: view.unavailableReason,
    }
  })
}

function changedFields(before: NftRecord, after: NftRecord): NftPayload['changed'] {
  const previous = editionPayload(before)
  const current = editionPayload(after)
  const priceChanged =
    listingPrice(before) !== listingPrice(after) ||
    current.some((edition, index) => edition.price !== previous[index]?.price)
  const availabilityChanged =
    totalAvailable(before) !== totalAvailable(after) ||
    nftStatus(before) !== nftStatus(after) ||
    current.some((edition, index) => {
      const old = previous[index]
      return (
        edition.available !== old?.available ||
        edition.status !== old.status ||
        edition.unavailableReason !== old.unavailableReason
      )
    })
  return [
    ...(priceChanged ? (['price'] as const) : []),
    ...(availabilityChanged ? (['availability'] as const) : []),
  ]
}

function nftSnapshot(nft: NftRecord, changed: NftPayload['changed'], reason: NftChangeReason) {
  return {
    price: listingPrice(nft),
    status: nftStatus(nft),
    totalAvailable: totalAvailable(nft),
    editions: editionPayload(nft),
    changed,
    reason,
  } satisfies NftPayload
}

function stamp() {
  return { eventId: uuid(), occurredAt: new Date().toISOString() }
}

function nftEnvelope(change: NftChange): NftUpdatedEvent {
  return {
    ...stamp(),
    type: 'nft.updated',
    resource: { kind: 'nft', id: change.id },
    version: change.version,
    userId: null,
    payload: nftSnapshot(change.after, changedFields(change.before, change.after), change.reason),
  }
}

function orderEnvelope(change: OrderChange): OrderUpdatedEvent {
  const { after } = change
  return {
    ...stamp(),
    type: 'order.updated',
    resource: { kind: 'order', id: change.id },
    version: change.version,
    userId: change.userId,
    payload: {
      status: after.status,
      updatedAt: after.updatedAt,
      declineReason: after.declineReason,
      receipt: after.receipt,
    },
  }
}

function walletEnvelope(change: WalletConnectionChange): WalletDisconnectedEvent {
  const { connection } = change
  return {
    ...stamp(),
    type: 'wallet.disconnected',
    resource: { kind: 'wallet-connection', id: change.id },
    version: change.version,
    userId: change.userId,
    payload: {
      walletId: connection.walletId,
      walletKey: connection.walletKey,
      network: connection.network,
      reason: change.reason,
      disconnectedAt: change.disconnectedAt,
    },
  }
}

export function envelopeFor(change: DbChange): AppEvent {
  switch (change.kind) {
    case 'nft':
      return nftEnvelope(change)
    case 'order':
      return orderEnvelope(change)
    case 'wallet-connection':
      return walletEnvelope(change)
  }
}

/**
 * MOCK-8: `nft.updated` ANTIGO. Leva o snapshot anterior (`previous`) com `version − 1` e um
 * `eventId` novo; o cliente deve descartá-lo pela regra de versão (contracts §6, regra 4).
 */
export function staleNftEnvelope(
  previous: NftRecord,
  currentVersion: number,
  reason: NftChangeReason,
): NftUpdatedEvent {
  return {
    ...stamp(),
    type: 'nft.updated',
    resource: { kind: 'nft', id: previous.id },
    version: currentVersion - 1,
    userId: null,
    payload: nftSnapshot(previous, [], reason),
  }
}
