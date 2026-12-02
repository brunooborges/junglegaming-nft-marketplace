/**
 * Regras de aceitação de eventos que dependem de memória (docs/contracts.md §6): `eventId` já visto
 * (LRU de 500) e última versão vista por recurso. O guarda não conhece o Query cache: cada recurso
 * compara também a versão da própria cópia antes de aplicar o patch.
 */

export const MAX_EVENT_IDS = 500
export const MAX_TRACKED_RESOURCES = 1000

export interface EventGuardOptions {
  maxEventIds?: number
  maxResources?: number
}

export interface EventGuard {
  /** `true` se o id já foi marcado; rever um id o torna o mais recente (LRU). */
  hasSeen: (eventId: string) => boolean
  markSeen: (eventId: string) => void
  /** Aceita só versões estritamente maiores que a última aceita para `resourceKey` (e a registra). */
  acceptVersion: (resourceKey: string, version: number) => boolean
  /** Esquece as versões cujas chaves casam (ex.: dados privados ao trocar de identidade). */
  forgetVersions: (matches: (resourceKey: string) => boolean) => void
}

/** Reinsere a chave no fim do `Map` (a mais recente) e remove as mais antigas acima do limite. */
function touch<V>(map: Map<string, V>, key: string, value: V, limit: number): void {
  map.delete(key)
  map.set(key, value)
  while (map.size > limit) {
    const oldest = map.keys().next()
    if (oldest.done === true) return
    map.delete(oldest.value)
  }
}

export function createEventGuard(options: EventGuardOptions = {}): EventGuard {
  const { maxEventIds = MAX_EVENT_IDS, maxResources = MAX_TRACKED_RESOURCES } = options
  const seen = new Map<string, true>()
  const versions = new Map<string, number>()

  return {
    hasSeen(eventId) {
      if (!seen.has(eventId)) return false
      touch(seen, eventId, true, maxEventIds)
      return true
    },
    markSeen(eventId) {
      touch(seen, eventId, true, maxEventIds)
    },
    acceptVersion(resourceKey, version) {
      const last = versions.get(resourceKey) ?? 0
      if (version <= last) return false
      touch(versions, resourceKey, version, maxResources)
      return true
    },
    forgetVersions(matches) {
      for (const key of [...versions.keys()]) {
        if (matches(key)) versions.delete(key)
      }
    },
  }
}
