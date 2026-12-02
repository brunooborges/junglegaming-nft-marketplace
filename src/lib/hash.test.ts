import { describe, expect, it } from 'vitest'
import { canonicalJson, sha256Hex } from './hash'

describe('canonicalJson', () => {
  it('sorts object keys at every depth', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}')
  })

  it('produces the same text regardless of key insertion order', () => {
    expect(canonicalJson({ x: 1, y: 2 })).toBe(canonicalJson({ y: 2, x: 1 }))
  })

  it('drops undefined properties but keeps null and array order', () => {
    expect(canonicalJson({ a: undefined, b: null, c: [3, 1, undefined] })).toBe(
      '{"b":null,"c":[3,1,null]}',
    )
  })

  it('serializes primitives and strings with special characters', () => {
    expect(canonicalJson('olá "mundo" 😀')).toBe('"olá \\"mundo\\" 😀"')
    expect(canonicalJson(7)).toBe('7')
    expect(canonicalJson(null)).toBe('null')
  })
})

describe('sha256Hex', () => {
  it('matches the known digest of the empty string', async () => {
    expect(await sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
  })

  it('matches the known digest of "abc"', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  it('hashes UTF-8 text', async () => {
    expect(await sha256Hex('ação')).toMatch(/^[0-9a-f]{64}$/)
  })
})
