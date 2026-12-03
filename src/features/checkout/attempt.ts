import type { CreateOrderRequest } from '@/contracts'
import { uuid } from '@/lib/ids'

export interface Attempt {
  idempotencyKey: string
  quoteId: string
  quoteHash: string
  state: 'review' | 'submitted' | 'resolved'
  orderId: string | null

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

export function releaseAttempt(attempt: Attempt): Attempt {
  return { ...attempt, state: 'review', request: null, orderId: null }
}
