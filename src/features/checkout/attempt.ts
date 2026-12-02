import type { CreateOrderRequest } from '@/contracts'
import { uuid } from '@/lib/ids'

/**
 * Tentativa de pedido persistida em `sessionStorage['kurio:checkout:<userId>'].attempt` (docs/contracts.md
 * §5.1). Uma chave de idempotência por (usuário, cotação) por tentativa de revisão; ao enviar, a chave e
 * o corpo (`request`) ficam congelados até haver um `Order` ou uma recusa definitiva.
 */
export interface Attempt {
  idempotencyKey: string
  quoteId: string
  quoteHash: string
  state: 'review' | 'submitted' | 'resolved'
  orderId: string | null
  /** Corpo congelado ao enviar (inclui o `connectionId` usado). */
  request: CreateOrderRequest | null
}

export interface QuoteRef {
  id: string
  hash: string
}

function open(quote: QuoteRef, newKey: () => string): Attempt {
  return {
    idempotencyKey: newKey(),
    quoteId: quote.id,
    quoteHash: quote.hash,
    state: 'review',
    orderId: null,
    request: null,
  }
}

/**
 * Abre (ou reaproveita) a tentativa para a cotação mostrada. Chave nova só quando a cotação muda em
 * `review` (nova cotação, `QUOTE_STALE`, `QUOTE_EXPIRED`, `IDEMPOTENCY_KEY_REUSED`) ou depois de uma
 * tentativa resolvida. `submitted` fica congelada: eventos `nft.updated` não geram chave nova.
 */
export function beginAttempt(
  current: Attempt | null,
  quote: QuoteRef,
  newKey: () => string = uuid,
): Attempt {
  if (current === null || current.state === 'resolved') return open(quote, newKey)
  if (current.state === 'submitted') return current
  return current.quoteId === quote.id ? current : open(quote, newKey)
}

export function markSubmitted(attempt: Attempt, request: CreateOrderRequest): Attempt {
  return { ...attempt, state: 'submitted', request }
}

export function markOrder(attempt: Attempt, orderId: string): Attempt {
  return { ...attempt, orderId }
}

/** Recusa definitiva (4xx): volta à revisão; a próxima cotação (id novo) traz uma chave nova. */
export function releaseAttempt(attempt: Attempt): Attempt {
  return { ...attempt, state: 'review', request: null, orderId: null }
}

export function markResolved(attempt: Attempt): Attempt {
  return { ...attempt, state: 'resolved' }
}
