import {
  parseErrorDetails,
  type CreateOrderRequest,
  type FieldErrors,
  type Order,
  type Quote,
  type QuoteChange,
  type QuoteIssue,
  type WalletConnection,
  type WalletSelection,
} from '@/contracts'
import { isApiError, type ApiError } from '@/lib/http/api-error'
import { MAX_AUTOMATIC_RETRIES, isTransientError } from '@/lib/query-client'

export interface SubmitDeps {
  createOrder: (request: CreateOrderRequest, idempotencyKey: string) => Promise<Order>
  connect: (wallet: WalletSelection) => Promise<WalletConnection>

  wait?: (ms: number) => Promise<void>
}

export interface SubmitOptions {
  onRequest?: (request: CreateOrderRequest) => void
  maxRetries?: number
}

export type QuoteChangeReason = 'stale' | 'expired' | 'params' | 'key-reused'

export type SubmitOutcome =
  | { kind: 'created'; order: Order; request: CreateOrderRequest }
  | {
      kind: 'quote-changed'
      reason: QuoteChangeReason
      quote: Quote | null
      changes: QuoteChange[]
    }
  | { kind: 'blocked'; code: 'QUOTE_NOT_PURCHASABLE' | 'CHAIN_MISMATCH'; issues: QuoteIssue[] }
  | { kind: 'wallet-rejected' }
  | { kind: 'unauthenticated' }
  | { kind: 'invalid'; fieldErrors: FieldErrors | undefined }
  | { kind: 'rejected'; error: ApiError }
  | { kind: 'failed'; error: unknown }

const RETRY_PAUSE_MS = 400

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const RE_QUOTE: Readonly<Record<string, QuoteChangeReason>> = {
  QUOTE_EXPIRED: 'expired',
  QUOTE_PARAMS_MISMATCH: 'params',
  IDEMPOTENCY_KEY_REUSED: 'key-reused',
}

type Classified = SubmitOutcome | 'reconnect' | 'retry'

export function isDefinitiveRejection(error: unknown): error is ApiError {
  return (
    isApiError(error) &&
    error.kind === 'http' &&
    error.status !== undefined &&
    error.status >= 400 &&
    error.status < 500 &&
    !isTransientError(error)
  )
}

function classify(error: unknown): Classified {
  if (!isApiError(error)) return { kind: 'failed', error }
  switch (error.code) {
    case 'UNAUTHENTICATED':
    case 'SESSION_EXPIRED':
      return { kind: 'unauthenticated' }
    case 'QUOTE_STALE': {
      const details = parseErrorDetails('QUOTE_STALE', error.details)
      return {
        kind: 'quote-changed',
        reason: 'stale',
        quote: details?.quote ?? null,
        changes: details?.changes ?? [],
      }
    }
    case 'QUOTE_NOT_PURCHASABLE':
      return {
        kind: 'blocked',
        code: 'QUOTE_NOT_PURCHASABLE',
        issues: parseErrorDetails('QUOTE_NOT_PURCHASABLE', error.details)?.issues ?? [],
      }
    case 'CHAIN_MISMATCH':
      return { kind: 'blocked', code: 'CHAIN_MISMATCH', issues: [] }
    case 'VALIDATION_ERROR':
      return { kind: 'invalid', fieldErrors: error.fieldErrors }
    case 'WALLET_DISCONNECTED':
    case 'CONNECTION_NOT_FOUND':
      return 'reconnect'
    default: {
      const reason = RE_QUOTE[error.code]
      if (reason !== undefined) return { kind: 'quote-changed', reason, quote: null, changes: [] }
      if (isTransientError(error)) return 'retry'
      return isDefinitiveRejection(error) ? { kind: 'rejected', error } : { kind: 'failed', error }
    }
  }
}

export async function runSubmission(
  deps: SubmitDeps,
  idempotencyKey: string,
  frozen: CreateOrderRequest,
  options: SubmitOptions = {},
): Promise<SubmitOutcome> {
  const wait = deps.wait ?? sleep
  const maxRetries = options.maxRetries ?? MAX_AUTOMATIC_RETRIES
  let request = frozen
  let retries = 0
  let reconnected = false

  for (;;) {
    try {
      const order = await deps.createOrder(request, idempotencyKey)
      return { kind: 'created', order, request }
    } catch (error) {
      const verdict = classify(error)
      if (verdict === 'retry') {
        if (retries >= maxRetries) return { kind: 'failed', error }
        retries += 1
        await wait(RETRY_PAUSE_MS * retries)
      } else if (verdict === 'reconnect') {
        if (reconnected) return { kind: 'failed', error }
        reconnected = true
        try {
          const connection = await deps.connect(request.wallet)
          request = { ...request, connectionId: connection.id }
          options.onRequest?.(request)
        } catch (connectError) {
          if (isApiError(connectError) && connectError.code === 'WALLET_REJECTED') {
            return { kind: 'wallet-rejected' }
          }
          return isDefinitiveRejection(connectError)
            ? { kind: 'rejected', error: connectError }
            : { kind: 'failed', error: connectError }
        }
      } else {
        return verdict
      }
    }
  }
}
