import { env } from '@/lib/env'

export const SESSION_TTL_MS = 60 * 60 * 1000

export const QUOTE_TTL_MS = 5 * 60 * 1000

export const QUOTE_RETENTION_MS = 60 * 60 * 1000

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000

export const SETTLE_DELAY_MS = 3000

export const DEFAULT_LATENCY_MS = 200

export const SLOW_EXTRA_MS = 2500

export const TIMEOUT_LATENCY_MS = 15_000

export const WALLET_DROP_MS = 2000

export const RETRY_AFTER_MS = 1000

export const FLAKY_FAILURES = 3

export const VARIABLE_LATENCY_MIN_MS = 100
export const VARIABLE_LATENCY_MAX_MS = 1500
export const VARIABLE_LATENCY_SEED = 42

export const OUT_OF_ORDER_SLOW_MS = 1500
export const OUT_OF_ORDER_FAST_MS = 150

export const STORAGE_KEYS = {
  db: 'kurio-mock:db:v1',
  scenarios: 'kurio-mock:scenarios',
} as const

export const NETWORK_FEES = { ethereum: '0.0042', polygon: '0.0003', solana: '0.0001' } as const

export function apiPath(path: string): string {
  return `${env.VITE_API_BASE_URL.replace(/\/$/, '')}${path}`
}
