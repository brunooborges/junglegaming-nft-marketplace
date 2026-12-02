import { describe, expect, it } from 'vitest'
import { createSessionStorage } from './session-storage'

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

const STORED = { token: 'tok_1', userId: 'usr_a', expiresAt: '2026-06-01T13:00:00.000Z' }

function setup(initialLocal: Record<string, string> = {}) {
  const local = memoryStorage(initialLocal)
  const session = memoryStorage()
  let counter = 0
  const persistence = createSessionStorage({
    local,
    session,
    uuid: () => `00000000-0000-4000-8000-00000000000${String(counter++)}`,
  })
  return { local, session, persistence }
}

describe('stored session', () => {
  it('round-trips under kurio:session', () => {
    const { local, persistence } = setup()

    persistence.writeSession(STORED)

    expect(JSON.parse(local.getItem('kurio:session') ?? 'null')).toEqual(STORED)
    expect(persistence.readSession()).toEqual(STORED)
  })

  it.each([
    ['not json', '{oops'],
    ['missing token', JSON.stringify({ userId: 'usr_a', expiresAt: STORED.expiresAt })],
    ['bad date', JSON.stringify({ ...STORED, expiresAt: 'ontem' })],
    ['extra password field is stripped, not trusted', JSON.stringify({ ...STORED, password: 'x' })],
  ])('treats %s safely', (_label, raw) => {
    const { local, persistence } = setup({ 'kurio:session': raw })

    const read = persistence.readSession()

    if (read === null) expect(local.getItem('kurio:session')).toBeNull()
    else expect(read).toEqual(STORED)
  })

  it('clearSession removes it', () => {
    const { local, persistence } = setup()
    persistence.writeSession(STORED)

    persistence.clearSession()

    expect(local.getItem('kurio:session')).toBeNull()
  })
})

describe('guest id', () => {
  it('creates and persists a uuid on first use, then keeps returning it', () => {
    const { local, persistence } = setup()

    const first = persistence.getGuestId()

    expect(first).toBe('00000000-0000-4000-8000-000000000000')
    expect(local.getItem('kurio:guestId')).toBe(first)
    expect(persistence.getGuestId()).toBe(first)
  })

  it('keeps a valid stored id and replaces a malformed one', () => {
    const valid = '5b0d2a54-7d49-4c0b-8e5f-1c6f3b9e8a10'
    expect(setup({ 'kurio:guestId': valid }).persistence.getGuestId()).toBe(valid)

    const { local, persistence } = setup({ 'kurio:guestId': 'nao-e-uuid' })
    const replaced = persistence.getGuestId()
    expect(replaced).not.toBe('nao-e-uuid')
    expect(local.getItem('kurio:guestId')).toBe(replaced)
  })

  it('rotateGuestId stores a different id', () => {
    const { persistence } = setup()
    const before = persistence.getGuestId()

    const after = persistence.rotateGuestId()

    expect(after).not.toBe(before)
    expect(persistence.getGuestId()).toBe(after)
  })

  it('still answers a stable id when the storage is unavailable', () => {
    const persistence = createSessionStorage({ local: null, session: null, uuid: () => 'abc' })

    expect(persistence.getGuestId()).toBe('abc')
    expect(persistence.getGuestId()).toBe('abc')
  })
})

describe('merge pending flag', () => {
  it('stores the user whose merge failed and clears it', () => {
    const { persistence } = setup()
    expect(persistence.readMergePending()).toBeNull()

    persistence.setMergePending('usr_a')
    expect(persistence.readMergePending()).toEqual({ userId: 'usr_a' })

    persistence.clearMergePending()
    expect(persistence.readMergePending()).toBeNull()
  })
})

describe('checkout draft and intent (sessionStorage)', () => {
  it('clears only the draft of the given user', () => {
    const { session, persistence } = setup()
    session.setItem('kurio:checkout:usr_a', '{"step":1}')
    session.setItem('kurio:checkout:usr_b', '{"step":2}')

    persistence.clearCheckoutDraft('usr_a')

    expect(session.getItem('kurio:checkout:usr_a')).toBeNull()
    expect(session.getItem('kurio:checkout:usr_b')).toBe('{"step":2}')
  })

  it('clears the pending intent', () => {
    const { session, persistence } = setup()
    session.setItem('kurio:intent', '{"type":"favorite"}')

    persistence.clearIntent()

    expect(session.getItem('kurio:intent')).toBeNull()
  })

  it('does not throw without storage', () => {
    const persistence = createSessionStorage({ local: null, session: null })

    expect(() => {
      persistence.clearCheckoutDraft('usr_a')
      persistence.clearIntent()
      persistence.setMergePending('usr_a')
    }).not.toThrow()
  })
})
