import { QueryClient } from '@tanstack/react-query'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import { qk } from '@/lib/query-keys'
import { setupMockServer } from '@/mocks/test/server'
import { catalogListQueryOptions, prefetchCatalog } from './queries'

const { server } = setupMockServer()

describe('catalogListQueryOptions', () => {
  it('uses the normalized query as the key, so equivalent searches share the cache', () => {
    const a = catalogListQueryOptions({ collections: ['musica', 'arte-3d'] })
    const b = catalogListQueryOptions({ collections: ['arte-3d', 'musica'], page: 1 })

    expect(a.queryKey).toEqual(b.queryKey)
    expect(a.queryKey).toEqual(qk.catalog.list({ collections: ['arte-3d', 'musica'] }))
  })
})

describe('prefetchCatalog', () => {
  it('returns at once (never blocks the navigation) and fills the cache for the list, facets and highlights', async () => {
    const client = new QueryClient()

    prefetchCatalog(client, { tab: 'new' })

    // Voltou na hora: nada chegou ainda, o cache enche depois.
    expect(client.getQueryData(qk.catalog.facets())).toBeUndefined()

    await expect
      .poll(() => [
        client.getQueryData(qk.catalog.list({ tab: 'new' })) !== undefined,
        client.getQueryData(qk.catalog.facets()) !== undefined,
        client.getQueryData(qk.catalog.highlights()) !== undefined,
      ])
      .toEqual([true, true, true])
  })

  it('swallows a failing request: the screen shows the error state itself', async () => {
    server.use(http.get('*/api/nfts', () => HttpResponse.json({}, { status: 500 })))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    expect(() => {
      prefetchCatalog(client, {})
    }).not.toThrow()
    await expect.poll(() => client.getQueryState(qk.catalog.list({}))?.status).toBe('error')
  })
})
