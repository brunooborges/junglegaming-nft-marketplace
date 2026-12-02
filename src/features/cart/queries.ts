import { queryOptions } from '@tanstack/react-query'
import { shouldRetry } from '@/lib/query-client'
import { qk, type QueryOwner } from '@/lib/query-keys'
import { fetchCart, fetchQuote } from './api'
import { quoteKeyParams, quoteRequestBody, type QuoteTarget } from './quote-target'

/** Máximo de tentativas extras da cotação (ARCHITECTURE.md §7): uma, só em falha transitória. */
export const QUOTE_MAX_RETRIES = 1

/** `cart`: staleTime 0 (a tela sempre revalida ao montar; eventos e foco também). */
export function cartQueryOptions(owner: QueryOwner) {
  return queryOptions({
    queryKey: qk.cart(owner),
    queryFn: ({ signal }) => fetchCart(signal),
    staleTime: 0,
  })
}

/**
 * `quote`: `staleTime: Infinity`; uma nova key (versão do carrinho, rede, carteira) é uma nova
 * cotação. Eventos, mutação de cupom e reconexão a invalidam; o checkout agenda o refetch em `expiresAt`.
 */
export function quoteQueryOptions(owner: QueryOwner, cartVersion: number, target: QuoteTarget) {
  return queryOptions({
    queryKey: qk.quote(owner, quoteKeyParams(cartVersion, target)),
    queryFn: ({ signal }) => fetchQuote(quoteRequestBody(target), signal),
    staleTime: Infinity,
    retry: (failureCount, error) => shouldRetry(failureCount, error, QUOTE_MAX_RETRIES),
  })
}
