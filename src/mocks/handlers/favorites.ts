import { FavoritesSchema } from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { httpError } from '@/mocks/util/http-error'
import { route, type RouteContext } from './route'
import { getOwn } from '@/mocks/util/own'

function userIdOf(ctx: RouteContext): string {
  const id = ctx.auth.user?.id
  if (!id) throw httpError.unauthorized()
  return id
}

/** FAV-1..FAV-3 (contracts §4.3): idempotentes, mais recente primeiro. */
export function favoritesHandlers(app: MockApp) {
  const { db } = app
  const view = (userId: string) => ({
    nftIds: (getOwn(db.read().favorites, userId) ?? []).map((favorite) => favorite.nftId),
  })

  return [
    route(app, 'get', '/me/favorites', 'FAV-1', (ctx) => ({ body: view(userIdOf(ctx)) }), {
      auth: 'A',
      schema: FavoritesSchema,
    }),

    route(
      app,
      'put',
      '/me/favorites/:nftId',
      'FAV-2',
      (ctx) => {
        const userId = userIdOf(ctx)
        const nftId = ctx.param('nftId')
        if (!getOwn(db.read().nfts, nftId)) throw httpError.notFound('NFT_NOT_FOUND')
        db.transaction((draft) => {
          const list = getOwn(draft.favorites, userId) ?? []
          if (!list.some((favorite) => favorite.nftId === nftId)) {
            draft.favorites[userId] = [
              { nftId, addedAt: new Date(ctx.nowMs).toISOString() },
              ...list,
            ]
          }
        })
        return { body: view(userId) }
      },
      { auth: 'A', schema: FavoritesSchema },
    ),

    route(
      app,
      'delete',
      '/me/favorites/:nftId',
      'FAV-3',
      (ctx) => {
        const userId = userIdOf(ctx)
        const nftId = ctx.param('nftId')
        db.transaction((draft) => {
          draft.favorites[userId] = (getOwn(draft.favorites, userId) ?? []).filter(
            (favorite) => favorite.nftId !== nftId,
          )
        })
        return { body: view(userId) }
      },
      { auth: 'A', schema: FavoritesSchema },
    ),
  ]
}
