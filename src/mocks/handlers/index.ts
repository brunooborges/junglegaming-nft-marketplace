import type { RequestHandler } from 'msw'
import type { MockApp } from '@/mocks/app'
import { httpError } from '@/mocks/util/http-error'
import { authHandlers } from './auth'
import { cartHandlers } from './cart'
import { catalogHandlers } from './catalog'
import { controlHandlers } from './control'
import { favoritesHandlers } from './favorites'
import { orderHandlers } from './orders'
import { profileHandlers } from './profile'
import { quoteHandlers } from './quotes'
import { route } from './route'
import { walletConnectionHandlers } from './wallet-connections'
import { walletHandlers } from './wallets'

/**
 * Todos os handlers do mock. O coringa de `/api/*` vem por último: rota desconhecida →
 * 404 `NOT_FOUND` no envelope do contrato (e erro de rede sob `offline`, como qualquer REST).
 */
export function createHandlers(app: MockApp): RequestHandler[] {
  return [
    ...authHandlers(app),
    ...catalogHandlers(app),
    ...favoritesHandlers(app),
    ...cartHandlers(app),
    ...quoteHandlers(app),
    ...orderHandlers(app),
    ...profileHandlers(app),
    ...walletHandlers(app),
    ...walletConnectionHandlers(app),
    ...controlHandlers(app),
    route(app, 'all', '/*', 'NOT-FOUND', () => {
      throw httpError.notFound()
    }),
  ]
}
