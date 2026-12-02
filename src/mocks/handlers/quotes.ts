import { QuoteRequestSchema, QuoteSchema } from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { calculateQuote, storeQuote } from '@/mocks/domain/quotes'
import { resolveWalletSelection } from '@/mocks/domain/wallet-selection'
import { httpError } from '@/mocks/util/http-error'
import { parseBody, route } from './route'

/** QUOTE-1 (contracts §4.5): a cotação é a fonte dos totais; é persistida por 1 h. */
export function quoteHandlers(app: MockApp) {
  const { db } = app

  return [
    route(
      app,
      'post',
      '/quotes',
      'QUOTE-1',
      async (ctx) => {
        const owner = ctx.auth.owner
        if (!owner) throw httpError.unauthorized()
        const body = parseBody(QuoteRequestSchema, await ctx.optionalJson())
        // `wallet` exige sessão: visitante com carteira → 401.
        if (body.wallet && !ctx.auth.user) throw httpError.unauthorized()
        const state = db.read()
        const wallet =
          body.wallet && ctx.auth.user
            ? resolveWalletSelection(state, ctx.auth.user.id, body.wallet)
            : null
        const calculated = await calculateQuote({
          state,
          ownerKey: owner.key,
          requestedNetwork: body.network,
          wallet,
          nowMs: ctx.nowMs,
        })
        const quote = db.transaction((draft) =>
          storeQuote(draft, calculated, ctx.auth.user?.id ?? null, ctx.nowMs),
        )
        return { body: quote }
      },
      { auth: 'G', schema: QuoteSchema },
    ),
  ]
}
