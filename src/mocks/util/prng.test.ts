import { describe, expect, it } from 'vitest'
import { intBetween, mulberry32, pick, shuffle } from './prng'

describe('mulberry32', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)

    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()])
  })

  it('differs across seeds and stays within [0, 1)', () => {
    const values = Array.from({ length: 200 }, () => mulberry32(1).next())
    const other = mulberry32(2).next()

    expect(other).not.toBe(values[0])
    for (let i = 0; i < 200; i += 1) {
      const n = mulberry32(i).next()
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(1)
    }
  })

  it('resumes from a saved state', () => {
    const first = mulberry32(7)
    first.next()
    const resumed = mulberry32(7, first.getState())

    expect(resumed.next()).toBe(first.next())
  })
})

describe('prng helpers', () => {
  it('intBetween is inclusive on both ends', () => {
    const rng = mulberry32(3)
    const seen = new Set(Array.from({ length: 300 }, () => intBetween(rng, 1, 3)))

    expect([...seen].sort()).toEqual([1, 2, 3])
  })

  it('pick returns an element and throws on an empty list', () => {
    expect(['a', 'b']).toContain(pick(mulberry32(1), ['a', 'b']))
    expect(() => pick(mulberry32(1), [])).toThrow()
  })

  it('shuffle returns a permutation without mutating the input', () => {
    const input = [1, 2, 3, 4, 5]
    const output = shuffle(mulberry32(9), input)

    expect(input).toEqual([1, 2, 3, 4, 5])
    expect([...output].sort()).toEqual(input)
  })
})
