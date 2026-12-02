import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type { Cart, Quote } from '@/contracts'
import { useSessionManager } from '@/features/auth'
import type { QueryOwner } from '@/lib/query-keys'
import { ownerOf } from './owner'
import { cartQueryOptions, quoteQueryOptions } from './queries'
import type { QuoteTarget } from './quote-target'

/** Dono atual do carrinho (usuário ou visitante), reativo à sessão. */
export function useCartOwner(): QueryOwner {
  const session = useSessionManager()
  const state = useSyncExternalStore(session.subscribe, session.getState)
  return ownerOf(state)
}

/** CART-1 do dono atual. */
export function useCart() {
  return useQuery(cartQueryOptions(useCartOwner()))
}

/**
 * Quantidade de itens para o badge do cabeçalho. Só existe com o carrinho carregado: enquanto
 * carrega ou se falhar, não há badge (nada de zero inventado).
 */
export function useCartCount(): number | undefined {
  const { data } = useCart()
  return data?.itemCount
}

const EXPIRY_MARGIN_MS = 250
const MIN_REFETCH_MS = 1000

/** Intervalo até `expiresAt` (a cotação vence; uma nova a substitui). */
export function msUntilExpiry(expiresAt: string, now: number = Date.now()): number {
  return Math.max(MIN_REFETCH_MS, Date.parse(expiresAt) - now + EXPIRY_MARGIN_MS)
}

export interface UseQuoteOptions {
  /** `false` congela a cotação (o checkout a congela enquanto a tentativa está enviada). */
  enabled?: boolean
  /** Agenda um refetch no `expiresAt` (checkout). A página do carrinho só precisa dos totais. */
  refetchAtExpiry?: boolean
}

export interface QuoteState {
  quote: Quote | undefined
  /** A cotação mostrada é a anterior (outra key carregando): os totais ainda não valem. */
  isStale: boolean
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => void
}

/**
 * QUOTE-1 do carrinho carregado. A key leva `cartVersion`, então toda mutação do carrinho (incluindo
 * cupom) pede uma cotação nova; enquanto ela chega, a anterior segue na tela marcada como velha.
 */
export function useQuote(
  owner: QueryOwner,
  cart: Cart | undefined,
  target: QuoteTarget,
  options: UseQuoteOptions = {},
): QuoteState {
  const { enabled = true, refetchAtExpiry = false } = options
  const base = quoteQueryOptions(owner, cart?.version ?? 0, target)
  const query = useQuery({
    ...base,
    enabled: cart !== undefined && enabled,
    placeholderData: keepPreviousData,
    refetchInterval: refetchAtExpiry
      ? (current) => {
          const expiresAt = current.state.data?.expiresAt
          return expiresAt === undefined ? false : msUntilExpiry(expiresAt)
        }
      : false,
  })
  return {
    quote: query.data,
    isStale: query.isPlaceholderData,
    isPending: query.isPending && cart !== undefined,
    isError: query.isError,
    error: query.error,
    refetch: () => {
      void query.refetch()
    },
  }
}
