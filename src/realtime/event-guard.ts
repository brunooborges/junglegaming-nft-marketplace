export const MAX_EVENT_IDS = 500
export const MAX_TRACKED_RESOURCES = 1000

export interface EventGuardOptions {
  maxEventIds?: number
  maxResources?: number
}

export interface EventGuard {
  hasSeen: (eventId: string) => boolean
  markSeen: (eventId: string) => void

  acceptVersion: (resourceKey: string, version: number) => boolean

  forgetVersions: (matches: (resourceKey: string) => boolean) => void
}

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
