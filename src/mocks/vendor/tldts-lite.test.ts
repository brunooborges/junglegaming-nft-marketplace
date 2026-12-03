import { describe, expect, it } from 'vitest'
import { getDomain } from './tldts-lite'

describe('getDomain (tldts-lite)', () => {
  it('returns the last two labels of a multi-label host', () => {
    expect(getDomain('junglegaming-fawn.vercel.app')).toBe('vercel.app')
    expect(getDomain('api.example.com')).toBe('example.com')
  })

  it('returns short hosts unchanged', () => {
    expect(getDomain('localhost')).toBe('localhost')
    expect(getDomain('example.com')).toBe('example.com')
  })

  it('returns null for an empty host', () => {
    expect(getDomain('')).toBeNull()
  })
})
