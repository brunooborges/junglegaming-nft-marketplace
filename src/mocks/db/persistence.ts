import { SEED_VERSION } from '@/mocks/seed/constants'
import { SCHEMA_VERSION, type MockDbState } from './types'

/** Subconjunto de `Storage` usado pelo mock (em testes: um Map em memória). */
export interface KeyValueStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

const isObject = (value: unknown): boolean => typeof value === 'object' && value !== null

function isUsableState(value: unknown): value is MockDbState {
  if (typeof value !== 'object' || value === null) return false
  const state = value as Partial<MockDbState>
  return (
    state.schemaVersion === SCHEMA_VERSION &&
    state.seedVersion === SEED_VERSION &&
    isObject(state.nfts) &&
    isObject(state.users)
  )
}

/** Estado salvo, ou `null` (ausente, JSON inválido, outra versão de schema ou de seed → recriar). */
export function loadState(storage: KeyValueStorage, key: string): MockDbState | null {
  let raw: string | null
  try {
    raw = storage.getItem(key)
  } catch {
    return null
  }
  if (raw === null) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isUsableState(parsed) ? parsed : null
  } catch {
    return null
  }
}

let warnedAboutQuota = false

/** Escrita tolerante a cota cheia: avisa uma vez e segue em memória. */
export function saveState(storage: KeyValueStorage, key: string, serialized: string): void {
  try {
    storage.setItem(key, serialized)
  } catch (error: unknown) {
    if (warnedAboutQuota) return
    warnedAboutQuota = true
    console.warn('[mock] não foi possível persistir o banco (cota cheia?)', error)
  }
}

/** Só para testes. */
export function resetQuotaWarning(): void {
  warnedAboutQuota = false
}
