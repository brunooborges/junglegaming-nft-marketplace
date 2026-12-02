import * as z from 'zod'
import { describe, expect, it, vi } from 'vitest'
import { createJsonStore, safeStorage } from './storage'

const Schema = z.object({ token: z.string(), n: z.number() })

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => {
      data.clear()
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('createJsonStore', () => {
  it('writes and reads a value that matches the schema', () => {
    const store = createJsonStore(memoryStorage(), 'k', Schema)

    store.write({ token: 'abc', n: 1 })

    expect(store.read()).toEqual({ token: 'abc', n: 1 })
  })

  it('returns null when the key is missing', () => {
    expect(createJsonStore(memoryStorage(), 'k', Schema).read()).toBeNull()
  })

  it('clears corrupt JSON and returns null', () => {
    const storage = memoryStorage({ k: '{not json' })

    expect(createJsonStore(storage, 'k', Schema).read()).toBeNull()
    expect(storage.getItem('k')).toBeNull()
  })

  it('clears a value that does not match the schema', () => {
    const storage = memoryStorage({ k: JSON.stringify({ token: 1, n: 'x' }) })

    expect(createJsonStore(storage, 'k', Schema).read()).toBeNull()
    expect(storage.getItem('k')).toBeNull()
  })

  it('clear removes the key', () => {
    const storage = memoryStorage()
    const store = createJsonStore(storage, 'k', Schema)
    store.write({ token: 'a', n: 2 })

    store.clear()

    expect(storage.getItem('k')).toBeNull()
  })

  it('never throws when the storage is missing', () => {
    const store = createJsonStore(null, 'k', Schema)

    expect(() => {
      store.write({ token: 'a', n: 1 })
    }).not.toThrow()
    expect(store.read()).toBeNull()
    expect(() => {
      store.clear()
    }).not.toThrow()
  })

  it('never throws when every storage call throws (quota, privacy mode)', () => {
    const boom = (): never => {
      throw new Error('SecurityError')
    }
    const storage = { getItem: boom, setItem: boom, removeItem: boom } as unknown as Storage
    const store = createJsonStore(storage, 'k', Schema)

    expect(store.read()).toBeNull()
    expect(() => {
      store.write({ token: 'a', n: 1 })
    }).not.toThrow()
    expect(() => {
      store.clear()
    }).not.toThrow()
  })
})

describe('safeStorage', () => {
  it('returns the requested storage', () => {
    expect(safeStorage('local')).toBe(window.localStorage)
    expect(safeStorage('session')).toBe(window.sessionStorage)
  })

  it('returns null when reading the storage property throws', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(safeStorage('local')).toBeNull()
    spy.mockRestore()
  })
})
