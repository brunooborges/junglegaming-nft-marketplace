import { afterEach, describe, expect, it, vi } from 'vitest'
import { uuid } from './ids'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('uuid', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns a v4 uuid', () => {
    expect(uuid()).toMatch(UUID_V4)
  })

  it('returns a different value on each call', () => {
    expect(uuid()).not.toBe(uuid())
  })

  it('falls back to getRandomValues when randomUUID is unavailable (insecure contexts)', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(0xab)
        return bytes
      },
    })

    expect(uuid()).toMatch(UUID_V4)
  })
})
