import {
  EventSchema,
  SCENARIO_IDS,
  type AppEvent,
  type MockPatchNftRequest,
  type MockSettleOrderRequest,
  type MockState,
  type NftDetail,
  type Order,
  type ScenarioId,
} from '@/contracts'
import { isValidDecimalString } from '@/lib/money'
import type { MockApp } from '@/mocks/app'
import { detailOf } from '@/mocks/domain/catalog-views'
import { dropConnectionInDraft, settleOrderInDraft } from '@/mocks/domain/orders-settle'
import type { Upkeep } from '@/mocks/domain/upkeep'
import { SEED_VERSION } from '@/mocks/seed/constants'
import { fieldError } from '@/mocks/util/field-errors'
import { httpError } from '@/mocks/util/http-error'
import { getOwn } from '@/mocks/util/own'

/**
 * Operações de controle do mock (contracts §7, MOCK-1..6 e 10). Mutam o **servidor mock** (DB e
 * mudanças publicadas), nunca a UI. Síncronas: o chamador as roda sob o lock (rotas `/__mock`
 * já rodam; `window.__mock` usa `lock.run`). MOCK-7/8/9 e `emit` agem nos sockets do servidor mock.
 */

export interface MockControl {
  reset: (scenarios?: readonly ScenarioId[]) => void
  setScenarios: (scenarios: readonly ScenarioId[]) => void
  state: () => MockState
  patchNft: (nftId: string, request: MockPatchNftRequest) => NftDetail
  settleOrder: (orderId: string, request: MockSettleOrderRequest) => Order
  disconnectConnection: (connectionId: string) => void
  expireSessions: (userId?: string) => void
  /** Hook `emit` (só `window.__mock`): entrega um envelope válido à sua audiência. */
  emitEvent: (event: AppEvent) => void
  /** MOCK-7. */
  duplicateLast: (type?: string) => void
  /** MOCK-8. */
  staleNft: (nftId: string) => void
  /** MOCK-9. */
  disconnectSockets: (blockReconnectMs?: number) => void
}

function invalidField(path: string) {
  return httpError.badRequest('VALIDATION_ERROR', {
    fieldErrors: { [path]: [fieldError('INVALID_FORMAT')] },
  })
}

export function createControl(app: MockApp, upkeep: Upkeep): MockControl {
  const { db, scenarios, socket } = app

  return {
    reset(requested) {
      upkeep.dispose()
      socket.reset()
      db.reset()
      if (requested === undefined) scenarios.rearm()
      else scenarios.activate(requested)
      socket.syncScenarios()
      upkeep.scheduleAll()
    },

    setScenarios(requested) {
      scenarios.activate(requested)
      socket.syncScenarios()
    },

    state() {
      return {
        scenarios: scenarios.active(),
        seedVersion: SEED_VERSION,
        now: new Date().toISOString(),
        available: [...SCENARIO_IDS],
      }
    },

    patchNft(nftId, request) {
      if (!getOwn(db.read().nfts, nftId)) throw httpError.notFound('NFT_NOT_FOUND')
      return db.transaction((draft, emit) => {
        const nft = getOwn(draft.nfts, nftId)
        if (!nft) throw httpError.notFound('NFT_NOT_FOUND')
        const before = structuredClone(nft)
        let priceChanged = false
        for (const patch of request.editions) {
          const edition = nft.editions.find((candidate) => candidate.id === patch.id)
          if (!edition) throw httpError.notFound('EDITION_NOT_FOUND')
          if (patch.price !== undefined) {
            if (!isValidDecimalString(patch.price)) throw invalidField('editions.price')
            priceChanged ||= patch.price !== edition.price
            edition.price = patch.price
          }
          if (patch.available !== undefined) {
            if (patch.available > edition.supply) throw invalidField('editions.available')
            edition.available = patch.available
          }
          if (patch.status === 'sold_out') {
            edition.available = 0
            edition.unavailableReason = null
          } else if (patch.status === 'unavailable') {
            priceChanged ||= edition.price !== null
            edition.unavailableReason = 'PAUSED'
            edition.price = null
          } else if (patch.status === 'available') {
            edition.unavailableReason = null
            if (edition.price === null) throw invalidField('editions.price')
          }
        }
        nft.version += 1
        emit({
          kind: 'nft',
          id: nftId,
          version: nft.version,
          reason: priceChanged ? 'price_changed' : 'availability_changed',
          before,
          after: nft,
        })
        return detailOf(nft)
      })
    },

    settleOrder(orderId, request) {
      const record = getOwn(db.read().orders, orderId)
      if (!record) throw httpError.notFound('ORDER_NOT_FOUND')
      if (record.order.status !== 'pending') throw httpError.conflict('ORDER_NOT_PENDING')
      return db.transaction((draft, emit) =>
        settleOrderInDraft(
          draft,
          orderId,
          request.status === 'confirmed'
            ? { status: 'confirmed' }
            : { status: 'declined', reason: request.declineReason ?? 'insufficient_funds' },
          Date.now(),
          emit,
        ),
      )
    },

    disconnectConnection(connectionId) {
      if (!getOwn(db.read().connections, connectionId))
        throw httpError.notFound('CONNECTION_NOT_FOUND')
      db.transaction((draft, emit) => {
        dropConnectionInDraft(draft, connectionId, 'provider', Date.now(), emit)
      })
    },

    expireSessions(userId) {
      const nowIso = new Date().toISOString()
      db.transaction((draft) => {
        for (const session of Object.values(draft.sessions)) {
          if (userId === undefined || session.userId === userId) session.expiresAt = nowIso
        }
      })
    },

    emitEvent(event) {
      socket.emit(EventSchema.parse(event))
    },

    duplicateLast(type) {
      socket.duplicateLast(type)
    },

    staleNft(nftId) {
      socket.stale(nftId)
    },

    disconnectSockets(blockReconnectMs) {
      socket.disconnect(blockReconnectMs)
    },
  }
}
