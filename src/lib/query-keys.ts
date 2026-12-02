import type { CatalogQueryInput, Network, OrderStatus } from '@/contracts'
import { normalizeCatalogQuery } from './catalog-query'

/**
 * Fábrica de query keys (ARCHITECTURE.md §6). Todo dado privado fica sob `['user', userId]`, então
 * a troca de usuário limpa tudo com `removeQueries({ queryKey: qk.userScope(userId) })`.
 * `owner` = `['user', userId]` ou `['guest', guestId]`.
 */

export type QueryOwner = readonly ['user', string] | readonly ['guest', string]

export interface QuoteKeyParams {
  cartVersion: number
  network: Network | null
  /** `null` para carteira avulsa ou sem carteira. */
  walletId: string | null
  /** Carteira avulsa (`oneoff:<rede>:<endereço>`): duas avulsas da mesma rede não dividem cotação. */
  walletKey?: string | null
}

export interface OrderListFilter {
  status?: OrderStatus | undefined
  txHash?: string | undefined
}

export const qk = {
  /** Prefixo de todos os dados privados de um usuário. */
  userScope: (userId: string) => ['user', userId] as const,

  owner: {
    user: (userId: string): QueryOwner => ['user', userId],
    guest: (guestId: string): QueryOwner => ['guest', guestId],
  },

  session: () => ['session'] as const,

  catalog: {
    facets: () => ['catalog', 'facets'] as const,
    highlights: () => ['catalog', 'highlights'] as const,
    list: (query: CatalogQueryInput) => ['catalog', 'list', normalizeCatalogQuery(query)] as const,
    /** Prefixo de todas as listas (patch e invalidação por evento em tempo real). */
    lists: () => ['catalog', 'list'] as const,
  },

  nft: {
    /** Prefixo de detalhes e relacionados de todos os NFTs. */
    all: () => ['nft'] as const,
    detail: (id: string) => ['nft', id] as const,
    related: (id: string) => ['nft', id, 'related'] as const,
  },

  favorites: (userId: string) => ['user', userId, 'favorites'] as const,

  cart: (owner: QueryOwner) => [...owner, 'cart'] as const,

  quote: (owner: QueryOwner, params: QuoteKeyParams) =>
    [
      ...owner,
      'quote',
      {
        cartVersion: params.cartVersion,
        network: params.network,
        walletId: params.walletId,
        ...(params.walletKey === undefined ? {} : { walletKey: params.walletKey }),
      },
    ] as const,

  orders: {
    detail: (userId: string, orderId: string) => ['user', userId, 'orders', orderId] as const,
    list: (userId: string, filter: OrderListFilter) =>
      ['user', userId, 'orders', { status: filter.status, txHash: filter.txHash }] as const,
  },

  profile: (userId: string) => ['user', userId, 'profile'] as const,
  wallets: (userId: string) => ['user', userId, 'wallets'] as const,
  walletConnection: (userId: string, connectionId: string) =>
    ['user', userId, 'wallet-connection', connectionId] as const,
} as const
