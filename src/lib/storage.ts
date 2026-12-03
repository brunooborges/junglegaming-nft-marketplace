import type * as z from 'zod'

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface JsonStore<S extends z.ZodType> {
  read: () => z.output<S> | null
  write: (value: z.input<S>) => void
  clear: () => void
}

export function safeStorage(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null
    return kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function createJsonStore<S extends z.ZodType>(
  storage: StorageLike | null,
  key: string,
  schema: S,
): JsonStore<S> {
  function clear(): void {
    try {
      storage?.removeItem(key)
    } catch {}
  }

  return {
    read() {
      let raw: string | null
      try {
        raw = storage?.getItem(key) ?? null
      } catch {
        return null
      }
      if (raw === null) return null

      let json: unknown
      try {
        json = JSON.parse(raw)
      } catch {
        clear()
        return null
      }
      const parsed = schema.safeParse(json)
      if (!parsed.success) {
        clear()
        return null
      }
      return parsed.data
    },
    write(value) {
      try {
        storage?.setItem(key, JSON.stringify(value))
      } catch {}
    },
    clear,
  }
}
