import { CreateWalletConnectionRequestSchema, WalletConnectionSchema } from '@/contracts'
import { WALLET_DROP_MS } from '@/mocks/config'
import type { MockApp } from '@/mocks/app'
import { publicConnection } from '@/mocks/domain/orders-settle'
import { resolveWalletSelection } from '@/mocks/domain/wallet-selection'
import { httpError } from '@/mocks/util/http-error'
import { nextId } from '@/mocks/util/sequence-ids'
import { parseBody, route, type RouteContext } from './route'
import { getOwn } from '@/mocks/util/own'

function userIdOf(ctx: RouteContext): string {
  const id = ctx.auth.user?.id
  if (!id) throw httpError.unauthorized()
  return id
}

/** WC-1..WC-3 (contracts §4.6): conexão de carteira simulada. */
export function walletConnectionHandlers(app: MockApp) {
  const { db, scenarios } = app

  return [
    route(
      app,
      'post',
      '/wallet-connections',
      'WC-1',
      async (ctx) => {
        const userId = userIdOf(ctx)
        const body = parseBody(CreateWalletConnectionRequestSchema, await ctx.json())
        const wallet = resolveWalletSelection(db.read(), userId, body.wallet)
        const dropAtMs = scenarios.isActive('wallet-disconnect') ? ctx.nowMs + WALLET_DROP_MS : null
        const created = db.transaction((draft) => {
          const record = {
            id: nextId(draft, 'wc'),
            userId,
            walletId: wallet.walletId,
            walletKey: wallet.walletKey,
            address: wallet.address,
            network: wallet.network,
            status: 'connected' as const,
            disconnectReason: null,
            connectedAt: new Date(ctx.nowMs).toISOString(),
            disconnectedAt: null,
            version: 1,
            dropAtMs,
          }
          draft.connections[record.id] = record
          return record
        })
        if (dropAtMs !== null) app.schedule(dropAtMs)
        return { status: 201, body: publicConnection(created) }
      },
      { auth: 'A', schema: WalletConnectionSchema },
    ),

    route(
      app,
      'get',
      '/wallet-connections/:connectionId',
      'WC-2',
      (ctx) => {
        const userId = userIdOf(ctx)
        const record = getOwn(db.read().connections, ctx.param('connectionId'))
        if (!record) throw httpError.notFound('CONNECTION_NOT_FOUND')
        if (record.userId !== userId) throw httpError.forbidden()
        return { body: publicConnection(record) }
      },
      { auth: 'A', schema: WalletConnectionSchema },
    ),

    route(
      app,
      'delete',
      '/wallet-connections/:connectionId',
      'WC-3',
      (ctx) => {
        const userId = userIdOf(ctx)
        const id = ctx.param('connectionId')
        const record = getOwn(db.read().connections, id)
        if (record?.userId === userId && record.status === 'connected') {
          db.transaction((draft) => {
            const target = getOwn(draft.connections, id)
            if (!target) return
            target.status = 'disconnected'
            target.disconnectReason = 'user'
            target.disconnectedAt = new Date(ctx.nowMs).toISOString()
            target.dropAtMs = null
            target.version += 1
          })
        }
        return { status: 204 }
      },
      { auth: 'A' },
    ),
  ]
}
