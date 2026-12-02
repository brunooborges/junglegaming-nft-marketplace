import { afterEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '@/mocks/config'
import { SEED_VERSION } from '@/mocks/seed/constants'
import { buildSeed, serializeState } from '@/mocks/seed'
import { nextId } from '@/mocks/util/sequence-ids'
import { createChangeBus, type DbChange } from './changes'
import { createLock } from './lock'
import { createMemoryStorage, loadState, resetQuotaWarning, saveState } from './persistence'
import { createDb } from './store'

afterEach(() => {
  vi.restoreAllMocks()
  resetQuotaWarning()
})

describe('createDb', () => {
  it('seeds an empty storage and persists the serialized seed', () => {
    const storage = createMemoryStorage()

    createDb({ storage })

    expect(storage.getItem(STORAGE_KEYS.db)).toBe(serializeState(buildSeed()))
  })

  it('restores a previously saved state', () => {
    const storage = createMemoryStorage()
    createDb({ storage }).transaction((draft) => {
      draft.seq.ord = 7
    })

    const reopened = createDb({ storage })

    expect(reopened.read().seq.ord).toBe(7)
  })

  it.each([
    ['invalid JSON', '{nope'],
    ['another schema version', JSON.stringify({ ...buildSeed(), schemaVersion: 99 })],
    ['another seed version', JSON.stringify({ ...buildSeed(), seedVersion: SEED_VERSION + 1 })],
    ['a non-object payload', '42'],
  ])('reseeds when the stored state has %s', (_label, raw) => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEYS.db, raw)

    const db = createDb({ storage })

    expect(db.serialize()).toBe(serializeState(buildSeed()))
  })

  it('commits a transaction by swapping the state and persisting it', () => {
    const storage = createMemoryStorage()
    const db = createDb({ storage })
    const before = db.read()

    const id = db.transaction((draft) => nextId(draft, 'ord'))

    expect(id).toBe('ord_000001')
    expect(db.read()).not.toBe(before)
    expect(before.seq.ord).toBe(0)
    expect(
      (JSON.parse(storage.getItem(STORAGE_KEYS.db) ?? '{}') as { seq: { ord: number } }).seq.ord,
    ).toBe(1)
  })

  it('discards the draft when the transaction throws', () => {
    const storage = createMemoryStorage()
    const db = createDb({ storage })
    const listener = vi.fn()
    db.subscribe(listener)

    expect(() =>
      db.transaction((draft, emit) => {
        draft.seq.ord = 99
        emit({ kind: 'nft' } as DbChange)
        throw new Error('boom')
      }),
    ).toThrow('boom')

    expect(db.read().seq.ord).toBe(0)
    expect(listener).not.toHaveBeenCalled()
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(serializeState(buildSeed()))
  })

  it('publishes changes only after the commit, with the new state already readable', () => {
    const db = createDb({ storage: createMemoryStorage() })
    let seenOrd: number | undefined
    db.subscribe(() => {
      seenOrd = db.read().seq.ord
    })

    db.transaction((draft, emit) => {
      draft.seq.ord = 5
      emit({ kind: 'nft', id: 'nft_001' } as DbChange)
    })

    expect(seenOrd).toBe(5)
  })

  it('reset restores the seed byte for byte, bumps the generation and persists', () => {
    const storage = createMemoryStorage()
    const db = createDb({ storage })
    db.transaction((draft) => {
      draft.seq.ord = 3
    })
    const generation = db.generation()

    db.reset()

    expect(db.serialize()).toBe(serializeState(buildSeed()))
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(serializeState(buildSeed()))
    expect(db.generation()).toBe(generation + 1)
  })

  it('warns once and keeps working in memory when the storage quota is exceeded', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const storage = createMemoryStorage()
    const db = createDb({ storage })
    storage.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError')
    }

    db.transaction((draft) => {
      draft.seq.ord = 1
    })
    db.transaction((draft) => {
      draft.seq.ord = 2
    })

    expect(db.read().seq.ord).toBe(2)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe('persistence helpers', () => {
  it('returns null when reading the storage throws', () => {
    const storage = createMemoryStorage()
    storage.getItem = () => {
      throw new Error('blocked')
    }

    expect(loadState(storage, 'k')).toBeNull()
  })

  it('saveState writes the serialized text', () => {
    const storage = createMemoryStorage()

    saveState(storage, 'k', 'abc')

    expect(storage.getItem('k')).toBe('abc')
    storage.removeItem('k')
    expect(storage.getItem('k')).toBeNull()
  })
})

describe('change bus', () => {
  it('skips empty batches, supports unsubscribe and survives a throwing listener', () => {
    const bus = createChangeBus()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const good = vi.fn()
    bus.subscribe(() => {
      throw new Error('bad')
    })
    const off = bus.subscribe(good)

    bus.publish([])
    expect(good).not.toHaveBeenCalled()
    bus.publish([{ kind: 'nft' } as DbChange])
    expect(good).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalled()
    off()
    bus.publish([{ kind: 'nft' } as DbChange])
    expect(good).toHaveBeenCalledTimes(1)
  })
})

describe('createLock', () => {
  it('runs tasks one at a time, in order, even across awaits', async () => {
    const lock = createLock()
    const log: string[] = []
    const slow = lock.run(async () => {
      log.push('a:start')
      await new Promise((resolve) => setTimeout(resolve, 20))
      log.push('a:end')
    })
    const fast = lock.run(() => {
      log.push('b')
    })

    await Promise.all([slow, fast])

    expect(log).toEqual(['a:start', 'a:end', 'b'])
  })

  it('keeps the queue alive after a failing task and returns the original error', async () => {
    const lock = createLock()

    await expect(
      lock.run(() => {
        throw new Error('first')
      }),
    ).rejects.toThrow('first')
    await expect(lock.run(() => 'second')).resolves.toBe('second')
  })
})
