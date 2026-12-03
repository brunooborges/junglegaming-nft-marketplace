import { env } from '@/lib/env'

/**
 * Constantes do servidor mock. Cada valor vem de docs/contracts.md (§4.1 sessão, §4.5 taxas e TTL,
 * §5 idempotência, §7 cenários) ou de ARCHITECTURE.md §13.
 */

/** TTL de sessão, não deslizante (contracts §4.1). */
export const SESSION_TTL_MS = 60 * 60 * 1000
/** TTL de uma cotação (contracts §4.5). */
export const QUOTE_TTL_MS = 5 * 60 * 1000
/** Cotações ficam persistidas por 1 h (contracts §4.5). */
export const QUOTE_RETENTION_MS = 60 * 60 * 1000
/** Chaves de idempotência valem 24 h (contracts §5.2, verificação 12). */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000
/** Liquidação do pedido: `createdAt + 3000 ms` (contracts §4.7). */
export const SETTLE_DELAY_MS = 3000
/** Latência REST padrão (contracts §7, cenário `default`). */
export const DEFAULT_LATENCY_MS = 200
/** `slow`: +2500 ms nos GET e em `POST /quotes`. */
export const SLOW_EXTRA_MS = 2500
/** `timeout` e `timeout-after-create`: acima do timeout de 10 000 ms do cliente. */
export const TIMEOUT_LATENCY_MS = 15_000
/** `wallet-disconnect`: a conexão cai 2000 ms depois de criada. */
export const WALLET_DROP_MS = 2000
/** `retryAfterMs` dos 503 simulados. */
export const RETRY_AFTER_MS = 1000
/** `flaky-then-ok`: quantas chamadas falham após a ativação. */
export const FLAKY_FAILURES = 3
/** `latency-variable`: faixa e semente (contracts §7). */
export const VARIABLE_LATENCY_MIN_MS = 100
export const VARIABLE_LATENCY_MAX_MS = 1500
export const VARIABLE_LATENCY_SEED = 42
/** `out-of-order`: ímpares lentas, pares rápidas (por ordem de chegada). */
export const OUT_OF_ORDER_SLOW_MS = 1500
export const OUT_OF_ORDER_FAST_MS = 150

export const STORAGE_KEYS = {
  db: 'kurio-mock:db:v1',
  scenarios: 'kurio-mock:scenarios',
} as const

/** Taxas de rede fixas (contracts §4.5 e §8). */
export const NETWORK_FEES = { ethereum: '0.0042', polygon: '0.0003', solana: '0.0001' } as const

/** Caminho absoluto de um endpoint, a partir de `VITE_API_BASE_URL`. */
export function apiPath(path: string): string {
  return `${env.VITE_API_BASE_URL.replace(/\/$/, '')}${path}`
}
