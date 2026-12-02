import {
  MockDuplicateLastRequestSchema,
  MockExpireSessionsRequestSchema,
  MockPatchNftRequestSchema,
  MockResetRequestSchema,
  MockScenariosRequestSchema,
  MockSettleOrderRequestSchema,
  MockSocketDisconnectRequestSchema,
  MockStaleNftRequestSchema,
  MockStateSchema,
  NftDetailSchema,
  OrderSchema,
} from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { parseBody, route } from './route'

/** MOCK-1..MOCK-10 (contracts §7). Sem auth, sem latência, nunca bloqueados por `offline`. */
export function controlHandlers(app: MockApp) {
  const { control } = app

  return [
    route(app, 'post', '/__mock/reset', 'MOCK-1', async (ctx) => {
      const body = parseBody(MockResetRequestSchema, await ctx.optionalJson())
      control.reset(body.scenarios)
      return { status: 204 }
    }),

    route(app, 'get', '/__mock/state', 'MOCK-2', () => ({ body: control.state() }), {
      schema: MockStateSchema,
    }),

    route(app, 'put', '/__mock/scenarios', 'MOCK-3', async (ctx) => {
      const body = parseBody(MockScenariosRequestSchema, await ctx.json())
      control.setScenarios(body.scenarios)
      return { status: 204 }
    }),

    route(
      app,
      'patch',
      '/__mock/nfts/:nftId',
      'MOCK-4',
      async (ctx) => {
        const body = parseBody(MockPatchNftRequestSchema, await ctx.json())
        return { body: control.patchNft(ctx.param('nftId'), body) }
      },
      { schema: NftDetailSchema },
    ),

    route(
      app,
      'post',
      '/__mock/orders/:orderId/settle',
      'MOCK-5',
      async (ctx) => {
        const body = parseBody(MockSettleOrderRequestSchema, await ctx.json())
        return { body: control.settleOrder(ctx.param('orderId'), body) }
      },
      { schema: OrderSchema },
    ),

    route(app, 'post', '/__mock/wallet-connections/:id/disconnect', 'MOCK-6', (ctx) => {
      control.disconnectConnection(ctx.param('id'))
      return { status: 204 }
    }),

    route(app, 'post', '/__mock/socket/duplicate-last', 'MOCK-7', async (ctx) => {
      const body = parseBody(MockDuplicateLastRequestSchema, await ctx.optionalJson())
      control.duplicateLast(body.type)
      return { status: 204 }
    }),

    route(app, 'post', '/__mock/socket/stale', 'MOCK-8', async (ctx) => {
      const body = parseBody(MockStaleNftRequestSchema, await ctx.json())
      control.staleNft(body.nftId)
      return { status: 204 }
    }),

    route(app, 'post', '/__mock/socket/disconnect', 'MOCK-9', async (ctx) => {
      const body = parseBody(MockSocketDisconnectRequestSchema, await ctx.optionalJson())
      control.disconnectSockets(body.blockReconnectMs)
      return { status: 204 }
    }),

    route(app, 'post', '/__mock/sessions/expire', 'MOCK-10', async (ctx) => {
      const body = parseBody(MockExpireSessionsRequestSchema, await ctx.optionalJson())
      control.expireSessions(body.userId)
      return { status: 204 }
    }),
  ]
}
