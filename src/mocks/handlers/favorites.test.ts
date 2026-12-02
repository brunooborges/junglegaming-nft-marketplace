import { describe, expect, it } from 'vitest'
import { FavoritesSchema } from '@/contracts'
import { request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

const list = () => request(FavoritesSchema, { url: '/me/favorites' })
const add = (id: string) => request(FavoritesSchema, { method: 'PUT', url: `/me/favorites/${id}` })
const remove = (id: string) =>
  request(FavoritesSchema, { method: 'DELETE', url: `/me/favorites/${id}` })

describe('favorites (FAV-1..FAV-3)', () => {
  it('requires authentication', async () => {
    await expect(list()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
    await expect(add('nft_001')).rejects.toMatchObject({ status: 401 })
    await expect(remove('nft_001')).rejects.toMatchObject({ status: 401 })
  })

  it('lists the seeded favorites, newest first', async () => {
    identity.loginAs('a')

    expect(await list()).toEqual({ nftIds: ['nft_001', 'nft_003', 'nft_010'] })
  })

  it('puts a new favorite at the front and is idempotent', async () => {
    identity.loginAs('a')

    expect((await add('nft_020')).nftIds).toEqual(['nft_020', 'nft_001', 'nft_003', 'nft_010'])
    expect((await add('nft_020')).nftIds).toEqual(['nft_020', 'nft_001', 'nft_003', 'nft_010'])
    expect((await add('nft_003')).nftIds).toEqual(['nft_020', 'nft_001', 'nft_003', 'nft_010'])
  })

  it('removes idempotently, 200 even when already absent', async () => {
    identity.loginAs('a')

    expect((await remove('nft_001')).nftIds).toEqual(['nft_003', 'nft_010'])
    expect((await remove('nft_001')).nftIds).toEqual(['nft_003', 'nft_010'])
  })

  it('answers 404 NFT_NOT_FOUND when favoriting a missing NFT', async () => {
    identity.loginAs('a')

    await expect(add('nft_999')).rejects.toMatchObject({ status: 404, code: 'NFT_NOT_FOUND' })
  })

  it('keeps each user list separate', async () => {
    identity.loginAs('b')

    expect(await list()).toEqual({ nftIds: ['nft_004'] })
  })

  it('favorite-fail turns PUT/DELETE into 503 with retryAfterMs 1000 but not the list', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['favorite-fail'])

    await expect(add('nft_020')).rejects.toMatchObject({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      retryAfterMs: 1000,
    })
    await expect(remove('nft_001')).rejects.toMatchObject({ status: 503 })
    expect((await list()).nftIds).toContain('nft_001')
  })

  it('favorite-fail does not mask authentication: anonymous callers still get 401', async () => {
    app.control.setScenarios(['favorite-fail'])

    await expect(add('nft_020')).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
    await expect(remove('nft_001')).rejects.toMatchObject({ status: 401 })
  })
})
