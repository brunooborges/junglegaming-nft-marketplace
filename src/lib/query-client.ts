import { QueryClient } from '@tanstack/react-query'
import { isApiError } from './http/api-error'

const STALE_TIME_MS = 30_000
const GC_TIME_MS = 5 * 60_000

export const MAX_AUTOMATIC_RETRIES = 2

const BACKOFF_BASE_MS = 500
const BACKOFF_CAP_MS = 8000
const JITTER_MAX_MS = 250

export const RETRY_AFTER_CAP_MS = 30_000

const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([408, 429, 500, 502, 503, 504])

export function isTransientError(error: unknown): boolean {
  if (!isApiError(error)) return false
  if (error.kind === 'network' || error.kind === 'timeout') return true
  return error.kind === 'http' && error.status !== undefined && TRANSIENT_STATUSES.has(error.status)
}

export function shouldRetry(
  failureCount: number,
  error: unknown,
  maxRetries: number = MAX_AUTOMATIC_RETRIES,
): boolean {
  return failureCount < maxRetries && isTransientError(error)
}

export function retryDelay(
  failureCount: number,
  error: unknown,
  random: () => number = Math.random,
): number {
  if (isApiError(error)) {
    const { retryAfterMs } = error
    if (retryAfterMs !== undefined && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
      return Math.min(retryAfterMs, RETRY_AFTER_CAP_MS)
    }
  }
  const backoff = Math.min(BACKOFF_BASE_MS * 2 ** failureCount, BACKOFF_CAP_MS)
  return backoff + Math.floor(random() * JITTER_MAX_MS)
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        gcTime: GC_TIME_MS,
        refetchOnWindowFocus: true,
        retry: shouldRetry,
        retryDelay,
      },
      mutations: { retry: false },
    },
  })
}

export const queryClient = createQueryClient()
