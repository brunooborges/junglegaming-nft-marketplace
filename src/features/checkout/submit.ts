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
import { isApiError } from '@/lib/http/api-error'
import { MAX_AUTOMATIC_RETRIES, isTransientError } from '@/lib/query-client'

/**
 * Envio idempotente do pedido (ARCHITECTURE.md §10, docs/contracts.md §5). Não conhece React: recebe
 * as chamadas por injeção. Regras:
 * - timeout, rede e 503 repetem (até 2 vezes) com a MESMA chave e o MESMO corpo;
 * - `WALLET_DISCONNECTED` reconecta uma vez e reenvia com a mesma chave (o `connectionId` não entra no
 *   hash do corpo, por isso reconectar recupera o mesmo pedido);
 * - cotação velha/expirada, chave reutilizada e bloqueios voltam como resultado, não como exceção.
 */

export interface SubmitDeps {
  createOrder: (request: CreateOrderRequest, idempotencyKey: string) => Promise<Order>
  connect: (wallet: WalletSelection) => Promise<WalletConnection>
  /** Pausa entre tentativas (injetável: os testes não esperam). */
  wait?: (ms: number) => Promise<void>
}

export interface SubmitOptions {
  /** Chamado quando o corpo congelado muda (nova conexão): quem persiste a tentativa o regrava. */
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
      return isTransientError(error) ? 'retry' : { kind: 'failed', error }
    }
  }
}

/**
 * Envia o corpo congelado. Devolve sempre um resultado (nunca lança). Tentativas extras só para falhas
 * transitórias e uma reconexão de carteira; esgotadas, o resultado é `failed` e a tela oferece
 * "Tentar novamente" com a mesma chave.
 */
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
          return isApiError(connectError) && connectError.code === 'WALLET_REJECTED'
            ? { kind: 'wallet-rejected' }
            : { kind: 'failed', error: connectError }
        }
      } else {
        return verdict
      }
    }
  }
}
