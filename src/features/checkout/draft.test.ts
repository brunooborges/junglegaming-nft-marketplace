import { describe, expect, it } from 'vitest'
import type { StorageLike } from '@/lib/storage'
import { markSubmitted } from './attempt'
import { createDraftStore, emptyDraft } from './draft'
import { buildRequest } from './test-fixtures'

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

const attempt = markSubmitted(
  {
    idempotencyKey: '8d1c2b6e-4b1a-4c52-9f0e-6a7b8c9d0e1f',
    quoteId: 'qt_1',
    quoteHash: 'h1',
    state: 'review',
    orderId: null,
    request: null,
  },
  buildRequest(),
)

describe('createDraftStore', () => {
  it('round-trips the form, the wallet choice and the frozen attempt', () => {
    const storage = createMemoryStorage()
    const store = createDraftStore('usr_a', storage)
    const draft = {
      ...emptyDraft(),
      walletId: 'wal_a_primary',
      form: { ...emptyDraft().form, displayName: 'Ana' },
      attempt,
    }

    store.write(draft)

    expect(createDraftStore('usr_a', storage).read()).toEqual(draft)
    expect(storage.getItem('kurio:checkout:usr_a')).not.toBeNull()
  })

  it('is isolated per user', () => {
    const storage = createMemoryStorage()
    createDraftStore('usr_a', storage).write({ ...emptyDraft(), walletId: 'wal_a_primary' })

    expect(createDraftStore('usr_b', storage).read()).toBeNull()
  })

  it('drops a corrupted or out-of-schema draft instead of throwing', () => {
    const storage = createMemoryStorage()
    storage.setItem('kurio:checkout:usr_a', '{not json')
    expect(createDraftStore('usr_a', storage).read()).toBeNull()
    storage.setItem('kurio:checkout:usr_a', JSON.stringify({ version: 2 }))
    expect(createDraftStore('usr_a', storage).read()).toBeNull()
    expect(storage.getItem('kurio:checkout:usr_a')).toBeNull()
  })

  it('clears the draft', () => {
    const storage = createMemoryStorage()
    const store = createDraftStore('usr_a', storage)
    store.write(emptyDraft())
    store.clear()
    expect(store.read()).toBeNull()
  })

  it('does nothing without storage (blocked by the browser)', () => {
    const store = createDraftStore('usr_a', null)
    store.write(emptyDraft())
    expect(store.read()).toBeNull()
    store.clear()
  })
})
