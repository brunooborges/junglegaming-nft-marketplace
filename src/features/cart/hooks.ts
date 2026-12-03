import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type { Cart, Quote } from '@/contracts'
import { useSessionManager } from '@/features/auth'
import type { QueryOwner } from '@/lib/query-keys'
import { ownerOf } from './owner'
import { cartQueryOptions, quoteQueryOptions } from './queries'
import type { QuoteTarget } from './quote-target'

export function useCartOwner(): QueryOwner {
  const session = useSessionManager()
  const state = useSyncExternalStore(session.subscribe, session.getState)
  return ownerOf(state)
}

export function useCart() {
  return useQuery(cartQueryOptions(useCartOwner()))
}

export function useCartCount(): number | undefined {
  const { data } = useCart()
  return data?.itemCount
}

const EXPIRY_MARGIN_MS = 250
const MIN_REFETCH_MS = 1000

export function msUntilExpiry(expiresAt: string, now: number = Date.now()): number {
  return Math.max(MIN_REFETCH_MS, Date.parse(expiresAt) - now + EXPIRY_MARGIN_MS)
}

export interface UseQuoteOptions {
  enabled?: boolean

  refetchAtExpiry?: boolean
}

export interface QuoteState {
  quote: Quote | undefined

  isStale: boolean
  isPending: boolean

  isFetching: boolean
  isError: boolean
  error: Error | null
  refetch: () => void
}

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
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: () => {
      void query.refetch()
    },
  }
}
