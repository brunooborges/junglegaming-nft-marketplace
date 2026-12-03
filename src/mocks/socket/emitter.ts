import type { AppEvent } from '@/contracts'
import type { DbChange, NftChangeReason } from '@/mocks/db/changes'
import type { MockDb } from '@/mocks/db/store'
import type { NftRecord } from '@/mocks/db/types'
import { fieldError } from '@/mocks/util/field-errors'
import { httpError } from '@/mocks/util/http-error'
import { getOwn } from '@/mocks/util/own'
import { envelopeFor, staleNftEnvelope } from './envelopes'
import type { Rooms } from './rooms'

export interface Emitter {
  onChanges: (changes: readonly DbChange[]) => void

  emit: (event: AppEvent) => void

  duplicateLast: (type?: string) => void

  stale: (nftId: string) => void

  reset: () => void
}

interface NftHistory {
  before: NftRecord
  version: number
  reason: NftChangeReason
}

function staleEnvelopeFor(nft: NftRecord, recorded: NftHistory | undefined) {
  if (nft.version <= 1) {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { nftId: [fieldError('OUT_OF_RANGE')] },
    })
  }
  const known = recorded?.version === nft.version ? recorded : undefined
  return staleNftEnvelope(
    known?.before ?? nft,
    nft.version,
    known?.reason ?? 'availability_changed',
  )
}

export function createEmitter(rooms: Rooms, db: MockDb): Emitter {
  let last: AppEvent | undefined
  const lastByType = new Map<string, AppEvent>()
  const history = new Map<string, NftHistory>()

  const emit = (event: AppEvent): void => {
    last = event
    lastByType.set(event.type, event)
    rooms.deliver(event)
  }

  const record = (change: DbChange): void => {
    if (change.kind !== 'nft') return
    history.set(change.id, {
      before: change.before,
      version: change.version,
      reason: change.reason,
    })
  }

  return {
    emit,

    onChanges(changes) {
      for (const change of changes) {
        record(change)
        emit(envelopeFor(change))
      }
    },

    duplicateLast(type) {
      const event = type === undefined ? last : lastByType.get(type)
      if (!event) throw httpError.notFound()
      rooms.deliver(event)
    },

    stale(nftId) {
      const nft = getOwn(db.read().nfts, nftId)
      if (!nft) throw httpError.notFound('NFT_NOT_FOUND')
      emit(staleEnvelopeFor(nft, history.get(nftId)))
    },

    reset() {
      last = undefined
      lastByType.clear()
      history.clear()
    },
  }
}
