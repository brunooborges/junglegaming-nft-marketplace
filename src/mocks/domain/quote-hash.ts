import type { Quote, QuoteChange } from '@/contracts'
import { canonicalJson, sha256Hex } from '@/lib/hash'
import { compare, parse, toDecimalString } from '@/lib/money'
import type { QuoteCore } from './quote-engine'

/** Hash canônico da cotação e diferenças entre duas cotações (contracts §5.3 e §4.7). */

type QuoteLike = Pick<
  QuoteCore,
  | 'cartVersion'
  | 'network'
  | 'walletKey'
  | 'lines'
  | 'coupon'
  | 'subtotal'
  | 'discount'
  | 'networkFee'
  | 'total'
>

const normalize = (value: string): string => toDecimalString(parse(value))
const isBlocked = (line: QuoteLike['lines'][number]): boolean =>
  line.issues.some((candidate) => candidate.severity === 'blocking')

/** Conteúdo econômico: sem `nftVersion` (outra edição mudar não invalida a cotação). */
export function quoteHashInput(quote: QuoteLike): object {
  return {
    cartVersion: quote.cartVersion,
    network: quote.network,
    walletKey: quote.walletKey,
    lines: quote.lines.map((line) => ({
      itemId: line.itemId,
      editionId: line.editionId,
      quantity: line.quantity,
      unitPrice: normalize(line.unitPrice),
      purchasable: !isBlocked(line),
    })),
    couponCode: quote.coupon?.code ?? null,
    couponStatus: quote.coupon?.status ?? null,
    subtotal: normalize(quote.subtotal),
    discount: normalize(quote.discount),
    networkFee: normalize(quote.networkFee),
    total: normalize(quote.total),
  }
}

export function hashQuote(quote: QuoteLike): Promise<string> {
  return sha256Hex(canonicalJson(quoteHashInput(quote)))
}

const sameMoney = (a: string, b: string): boolean => compare(parse(a), parse(b)) === 0
const statusOf = (line: QuoteLike['lines'][number]): string =>
  isBlocked(line) ? 'blocked' : 'purchasable'

function lineChanges(previous: Quote, next: Quote): QuoteChange[] {
  const changes: QuoteChange[] = []
  const nextById = new Map(next.lines.map((line) => [line.itemId, line]))
  for (const old of previous.lines) {
    const current = nextById.get(old.itemId)
    if (!current) {
      changes.push({ itemId: old.itemId, field: 'quantity', from: old.quantity, to: null })
      continue
    }
    if (!sameMoney(old.unitPrice, current.unitPrice)) {
      changes.push({
        itemId: old.itemId,
        field: 'unitPrice',
        from: old.unitPrice,
        to: current.unitPrice,
      })
    }
    if (old.available !== current.available) {
      changes.push({
        itemId: old.itemId,
        field: 'available',
        from: old.available,
        to: current.available,
      })
    }
    if (statusOf(old) !== statusOf(current)) {
      changes.push({
        itemId: old.itemId,
        field: 'status',
        from: statusOf(old),
        to: statusOf(current),
      })
    }
    if (old.quantity !== current.quantity) {
      changes.push({
        itemId: old.itemId,
        field: 'quantity',
        from: old.quantity,
        to: current.quantity,
      })
    }
  }
  const known = new Set(previous.lines.map((line) => line.itemId))
  for (const line of next.lines) {
    if (!known.has(line.itemId)) {
      changes.push({ itemId: line.itemId, field: 'quantity', from: null, to: line.quantity })
    }
  }
  return changes
}

/** O que mudou entre a cotação antiga e a recalculada (`details.changes` do QUOTE_STALE). */
export function diffQuotes(previous: Quote, next: Quote): QuoteChange[] {
  const changes = lineChanges(previous, next)
  if (!sameMoney(previous.networkFee, next.networkFee)) {
    changes.push({
      itemId: null,
      field: 'networkFee',
      from: previous.networkFee,
      to: next.networkFee,
    })
  }
  if (!sameMoney(previous.discount, next.discount)) {
    changes.push({ itemId: null, field: 'discount', from: previous.discount, to: next.discount })
  }
  const label = (quote: Quote): string | null =>
    quote.coupon ? `${quote.coupon.code}:${quote.coupon.status}` : null
  if (label(previous) !== label(next)) {
    changes.push({ itemId: null, field: 'coupon', from: label(previous), to: label(next) })
  }
  if (previous.cartVersion !== next.cartVersion) {
    changes.push({ itemId: null, field: 'cart', from: previous.cartVersion, to: next.cartVersion })
  }
  return changes
}
