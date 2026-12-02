import { STORAGE_KEYS } from '@/mocks/config'
import { buildSeed, serializeState } from '@/mocks/seed'
import { createChangeBus, type DbChange, type DbListener } from './changes'
import { loadState, saveState, type KeyValueStorage } from './persistence'
import type { MockDbState } from './types'

export type EmitChange = (change: DbChange) => void

export interface MockDb {
  /** Estado confirmado atual. Tratar como imutável; para mudar, use `transaction`. */
  read: () => MockDbState
  /**
   * Roda `fn` sobre um clone do estado. Sucesso: troca a referência, persiste e só então publica
   * as mudanças. Exceção: descarta o rascunho (nada é persistido nem publicado).
   */
  transaction: <T>(fn: (draft: MockDbState, emit: EmitChange) => T) => T
  /** Restaura a seed (byte a byte) e invalida timers pendentes (`generation` muda). */
  reset: () => void
  subscribe: (listener: DbListener) => () => void
  /** Muda a cada `reset`: timers capturam o valor e viram no-op se ele mudou. */
  generation: () => number
  serialize: () => string
}

export interface CreateDbOptions {
  storage: KeyValueStorage
  storageKey?: string
}

export function createDb({ storage, storageKey = STORAGE_KEYS.db }: CreateDbOptions): MockDb {
  const bus = createChangeBus()
  let generation = 0
  let state = loadState(storage, storageKey) ?? buildSeed()
  saveState(storage, storageKey, serializeState(state))

  return {
    read: () => state,
    transaction(fn) {
      const draft = structuredClone(state)
      const changes: DbChange[] = []
      const result = fn(draft, (change) => changes.push(change))
      state = draft
      saveState(storage, storageKey, serializeState(state))
      bus.publish(changes)
      return result
    },
    reset() {
      generation += 1
      state = buildSeed()
      saveState(storage, storageKey, serializeState(state))
    },
    subscribe: bus.subscribe,
    generation: () => generation,
    serialize: () => serializeState(state),
  }
}
