import { queryOptions } from '@tanstack/react-query'
import { shouldRetry } from '@/lib/query-client'
import { qk, type QueryOwner } from '@/lib/query-keys'
import { fetchCart, fetchQuote } from './api'
import { quoteKeyParams, quoteRequestBody, type QuoteTarget } from './quote-target'

export const QUOTE_MAX_RETRIES = 1

export function cartQueryOptions(owner: QueryOwner) {
  return queryOptions({
    queryKey: qk.cart(owner),
    queryFn: ({ signal }) => fetchCart(signal),
    staleTime: 0,
  })
}

export function quoteQueryOptions(owner: QueryOwner, cartVersion: number, target: QuoteTarget) {
  return queryOptions({
    queryKey: qk.quote(owner, quoteKeyParams(cartVersion, target)),
    queryFn: ({ signal }) => fetchQuote(quoteRequestBody(target), signal),
    staleTime: Infinity,
    retry: (failureCount, error) => shouldRetry(failureCount, error, QUOTE_MAX_RETRIES),
  })
}
