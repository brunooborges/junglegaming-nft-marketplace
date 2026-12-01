import { describe, expect, it } from 'vitest'
import { createQueryClient } from './query-client'

describe('createQueryClient', () => {
  it('applies the cache defaults from ARCHITECTURE.md section 7', () => {
    const queries = createQueryClient().getDefaultOptions().queries

    expect(queries?.staleTime).toBe(30_000)
    expect(queries?.gcTime).toBe(300_000)
    expect(queries?.refetchOnWindowFocus).toBe(true)
  })

  it('returns an isolated client on every call', () => {
    expect(createQueryClient()).not.toBe(createQueryClient())
  })
})
