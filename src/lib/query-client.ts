import { QueryClient } from '@tanstack/react-query'
import { isApiError } from './http/api-error'

const STALE_TIME_MS = 30_000
const GC_TIME_MS = 5 * 60_000

/** Tentativas automáticas além da primeira (ARCHITECTURE.md §7). */
export const MAX_AUTOMATIC_RETRIES = 2

const BACKOFF_BASE_MS = 500
const BACKOFF_CAP_MS = 8000
const JITTER_MAX_MS = 250
/** Um `retryAfterMs` absurdo (ou hostil) não pode travar a UI por minutos. */
export const RETRY_AFTER_CAP_MS = 30_000

/** Status HTTP transitórios: tempo esgotado (408), limite (429) e falhas de servidor/gateway. */
const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([408, 429, 500, 502, 503, 504])

/**
 * Só falhas transitórias merecem nova tentativa: rede, timeout e os status acima. Nunca outros
 * 4xx (400, 401, 403, 404, 409…), nunca cancelamento, nunca resposta fora do schema.
 */
export function isTransientError(error: unknown): boolean {
  if (!isApiError(error)) return false
  if (error.kind === 'network' || error.kind === 'timeout') return true
  return error.kind === 'http' && error.status !== undefined && TRANSIENT_STATUSES.has(error.status)
}

/** `retry` do TanStack Query. `maxRetries` permite limite menor por query (cotação: 1). */
export function shouldRetry(
  failureCount: number,
  error: unknown,
  maxRetries: number = MAX_AUTOMATIC_RETRIES,
): boolean {
  return failureCount < maxRetries && isTransientError(error)
}

/**
 * `retryDelay` do TanStack Query: `retryAfterMs` do servidor, se houver; senão
 * `min(500 × 2^n, 8000) + jitter(0–250 ms)`. `n` conta a partir de 0.
 */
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

/** Padrões do ARCHITECTURE.md §7. Mutations não fazem retry automático. */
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
