import type { Network, Quote } from '@/contracts'
import { QUOTE_RETENTION_MS, QUOTE_TTL_MS } from '@/mocks/config'
import type { MockDbState } from '@/mocks/db/types'
import { nextId } from '@/mocks/util/sequence-ids'
import { computeQuoteCore } from './quote-engine'
import { hashQuote } from './quote-hash'
import type { ResolvedWallet } from './wallet-selection'
import { getOwn } from '@/mocks/util/own'

/** Criação e persistência de cotações (retenção de 1 h, TTL de 5 min no relógio do mock). */

export interface BuildQuoteArgs {
  state: MockDbState
  ownerKey: string
  requestedNetwork: Network | undefined
  wallet: ResolvedWallet | null
  nowMs: number
}

/** Calcula a cotação (sem id): o hash é assíncrono, então roda antes da transação. */
export async function calculateQuote(
  args: BuildQuoteArgs,
): Promise<Omit<Quote, 'id' | 'createdAt' | 'expiresAt'>> {
  const core = computeQuoteCore({
    state: args.state,
    cart: getOwn(args.state.carts, args.ownerKey),
    requestedNetwork: args.requestedNetwork,
    wallet: args.wallet
      ? {
          walletId: args.wallet.walletId,
          walletKey: args.wallet.walletKey,
          network: args.wallet.network,
        }
      : null,
    nowMs: args.nowMs,
  })
  return { ...core, ownerKey: args.ownerKey, hash: await hashQuote(core) }
}

/** Dá id à cotação, persiste e descarta as que passaram da retenção. */
export function storeQuote(
  draft: MockDbState,
  calculated: Omit<Quote, 'id' | 'createdAt' | 'expiresAt'>,
  userId: string | null,
  nowMs: number,
): Quote {
  for (const [id, record] of Object.entries(draft.quotes)) {
    if (nowMs - record.createdAtMs > QUOTE_RETENTION_MS) Reflect.deleteProperty(draft.quotes, id)
  }
  const quote: Quote = {
    ...calculated,
    id: nextId(draft, 'qt'),
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + QUOTE_TTL_MS).toISOString(),
  }
  draft.quotes[quote.id] = {
    quote,
    userId,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + QUOTE_TTL_MS,
  }
  return quote
}
