import type { FieldErrors } from '@/contracts'
import {
  DEFAULT_LATENCY_MS,
  OUT_OF_ORDER_FAST_MS,
  OUT_OF_ORDER_SLOW_MS,
  RETRY_AFTER_MS,
  SLOW_EXTRA_MS,
  TIMEOUT_LATENCY_MS,
} from '@/mocks/config'
import type { MockDbState } from '@/mocks/db/types'
import { fieldError } from '@/mocks/util/field-errors'
import { MockHttpError } from '@/mocks/util/http-error'
import type { ScenarioId } from './ids'

/**
 * Registro declarativo dos cenários (docs/contracts.md §7). Cada definição responde só ao que
 * muda: latência, bloqueio da requisição (erro HTTP ou falha de rede) ou ação na ativação.
 * Comportamentos dentro de handlers (catalog-empty, one-shots de pedido, wallet-disconnect,
 * payment-*) consultam o runtime pelo id.
 */

export interface RouteInfo {
  method: string
  /** Id do endpoint no contrato (`CAT-3`, `ORD-1`…). */
  routeId: string
}

/** Contadores e PRNG persistidos que os cenários consomem. */
export interface ScenarioCounters {
  /** 1-based, por ordem de chegada. */
  nextOutOfOrderArrival: () => number
  /** `true` enquanto ainda restam falhas de `flaky-then-ok`. */
  takeFlakyFailure: () => boolean
  nextVariableLatency: () => number
}

export interface ScenarioDef {
  id: ScenarioId
  description: string
  latency?: (info: RouteInfo, counters: ScenarioCounters) => number | undefined
  gate?: (info: RouteInfo, counters: ScenarioCounters) => MockHttpError | 'network' | undefined
  /**
   * Quando o bloqueio vale: `early` (padrão) antes da autenticação, como falha de infraestrutura
   * (offline, 5xx); `late` depois dela, para falhas do próprio recurso (favoritar, conectar carteira).
   */
  gatePhase?: 'early' | 'late'
  onActivate?: (draft: MockDbState, nowMs: number) => void
}

const unavailable = (): MockHttpError =>
  new MockHttpError(503, 'SERVICE_UNAVAILABLE', { retryAfterMs: RETRY_AFTER_MS })

const isRoute = (info: RouteInfo, ...ids: string[]): boolean => ids.includes(info.routeId)

export const SCENARIOS: readonly ScenarioDef[] = [
  { id: 'default', description: 'Latência fixa de 200 ms; pedidos confirmam em 3000 ms.' },
  { id: 'catalog-empty', description: 'GET /nfts e GET /highlights vazios.' },
  {
    id: 'slow',
    description: '+2500 ms em todos os GET e em POST /quotes.',
    latency: (info) =>
      info.method === 'GET' || isRoute(info, 'QUOTE-1')
        ? DEFAULT_LATENCY_MS + SLOW_EXTRA_MS
        : undefined,
  },
  {
    id: 'latency-variable',
    description: 'Latência pseudoaleatória de 100 a 1500 ms (PRNG seed 42).',
    latency: (_info, counters) => counters.nextVariableLatency(),
  },
  {
    id: 'out-of-order',
    description: 'GET /nfts: chegadas ímpares 1500 ms, pares 150 ms.',
    latency: (info, counters) =>
      isRoute(info, 'CAT-3')
        ? counters.nextOutOfOrderArrival() % 2 === 1
          ? OUT_OF_ORDER_SLOW_MS
          : OUT_OF_ORDER_FAST_MS
        : undefined,
  },
  {
    id: 'offline',
    description: 'Todo REST (exceto /__mock) falha como erro de rede.',
    gate: (info) => (info.routeId.startsWith('MOCK-') ? undefined : 'network'),
  },
  {
    id: 'timeout',
    description: 'GET /nfts e GET /nfts/:id respondem após 15 000 ms.',
    latency: (info) => (isRoute(info, 'CAT-3', 'CAT-4') ? TIMEOUT_LATENCY_MS : undefined),
  },
  {
    id: 'http-500',
    description: 'GET /nfts → 500 INTERNAL_ERROR.',
    gate: (info) => (isRoute(info, 'CAT-3') ? new MockHttpError(500, 'INTERNAL_ERROR') : undefined),
  },
  {
    id: 'http-503',
    description: 'GET /nfts e GET /nfts/:id → 503 com retryAfterMs 1000.',
    gate: (info) => (isRoute(info, 'CAT-3', 'CAT-4') ? unavailable() : undefined),
  },
  {
    id: 'flaky-then-ok',
    description: 'As 3 primeiras GET /nfts após a ativação → 503; depois sucesso.',
    gate: (info, counters) =>
      isRoute(info, 'CAT-3') && counters.takeFlakyFailure() ? unavailable() : undefined,
  },
  {
    id: 'session-expired',
    description: 'Ao ativar, expira todas as sessões.',
    onActivate: (draft, nowMs) => {
      for (const session of Object.values(draft.sessions)) {
        session.expiresAt = new Date(nowMs).toISOString()
      }
    },
  },
  {
    id: 'session-expire-on-checkout',
    description: 'One-shot: a 1ª POST /orders autenticada expira a sessão e responde 401.',
  },
  {
    id: 'form-server-validation',
    description: 'PATCH /me/profile, POST/PATCH /me/wallets e POST /me/password → 400.',
  },
  {
    id: 'favorite-fail',
    description: 'PUT/DELETE /me/favorites/* → 503 com retryAfterMs 1000.',
    gatePhase: 'late',
    gate: (info) => (isRoute(info, 'FAV-2', 'FAV-3') ? unavailable() : undefined),
  },
  {
    id: 'price-changed',
    description: 'One-shot: na 1ª POST /orders, o preço da 1ª linha sobe 10 % → 409 QUOTE_STALE.',
  },
  {
    id: 'edition-sold-out',
    description: 'One-shot: na 1ª POST /orders, a edição da 1ª linha esgota → 409 QUOTE_STALE.',
  },
  {
    id: 'timeout-after-create',
    description: '1ª POST /orders por chave cria o pedido e responde após 15 000 ms.',
  },
  { id: 'payment-declined', description: 'Pedidos novos são recusados após 3000 ms.' },
  { id: 'payment-pending-long', description: 'Pedidos novos ficam pendentes até MOCK-5.' },
  {
    id: 'wallet-rejected',
    description: 'POST /wallet-connections → 409 WALLET_REJECTED.',
    gatePhase: 'late',
    gate: (info) => (isRoute(info, 'WC-1') ? new MockHttpError(409, 'WALLET_REJECTED') : undefined),
  },
  {
    id: 'wallet-disconnect',
    description: 'Conexões caem 2000 ms depois de criadas; POST /orders → 409 WALLET_DISCONNECTED.',
  },
]

export function scenarioDef(id: ScenarioId): ScenarioDef {
  const def = SCENARIOS.find((candidate) => candidate.id === id)
  if (!def) throw new Error(`Cenário sem definição: ${id}`)
  return def
}

/** `form-server-validation`: erros determinísticos por rota, mesmo com entrada válida. */
export function formValidationErrors(routeId: string): FieldErrors | undefined {
  switch (routeId) {
    case 'PRF-2':
      return { ensName: [fieldError('ENS_INVALID')] }
    case 'WAL-2':
    case 'WAL-3':
      return {
        address: [fieldError('ADDRESS_INVALID')],
        referralCode: [fieldError('REFERRAL_CODE_INVALID')],
      }
    case 'PRF-5':
      return { currentPassword: [fieldError('INVALID_CURRENT_PASSWORD')] }
    default:
      return undefined
  }
}
