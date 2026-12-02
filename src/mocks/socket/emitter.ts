import type { AppEvent } from '@/contracts'
import type { DbChange, NftChangeReason } from '@/mocks/db/changes'
import type { MockDb } from '@/mocks/db/store'
import type { NftRecord } from '@/mocks/db/types'
import { fieldError } from '@/mocks/util/field-errors'
import { httpError } from '@/mocks/util/http-error'
import { getOwn } from '@/mocks/util/own'
import { envelopeFor, staleNftEnvelope } from './envelopes'
import type { Rooms } from './rooms'

/**
 * Emissor: assina o barramento de mudanças do DB (`db.subscribe`, publicado só depois do commit) e
 * transforma cada `DbChange` em um envelope entregue às salas. Guarda o último envelope (global e
 * por tipo) para MOCK-7 e o snapshot anterior de cada NFT para MOCK-8. Eventos emitidos sem
 * sockets conectados se perdem (sem buffer, contracts §6): só o "último" fica na memória.
 */

export interface Emitter {
  /** Assinante do `db.subscribe`: um envelope por mudança, na ordem. */
  onChanges: (changes: readonly DbChange[]) => void
  /** Entrega e memoriza um envelope já montado (hook `emitEvent` e testes). */
  emit: (event: AppEvent) => void
  /** MOCK-7: reemite o último envelope (do tipo dado) com o MESMO `eventId`. */
  duplicateLast: (type?: string) => void
  /** MOCK-8: `nft.updated` com `version − 1` e o snapshot anterior, `eventId` novo. */
  stale: (nftId: string) => void
  /** MOCK-1: esquece o buffer e os snapshots. */
  reset: () => void
}

interface NftHistory {
  before: NftRecord
  version: number
  reason: NftChangeReason
}

/**
 * Envelope antigo de um NFT (MOCK-8). Sem versão anterior (`version` 1) não há o que reemitir:
 * `version − 1` seria 0, fora do contrato (`VersionSchema ≥ 1`). Se a última mudança registrada
 * não é a da versão atual (recarga, reset), usa o snapshot atual.
 */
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
