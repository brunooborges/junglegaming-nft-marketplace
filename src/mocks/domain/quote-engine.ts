import type { Network, Quote, QuoteIssue, QuoteLine } from '@/contracts'
import { add, compare, mulInt, parse, percentFloor, sub, toDecimalString } from '@/lib/money'
import { NETWORK_FEES } from '@/mocks/config'
import type { CartRecord, MockDbState } from '@/mocks/db/types'
import { currentPrice, findEditionOf } from './cart'
import { getOwn } from '@/mocks/util/own'

/**
 * Motor de cotação (contracts §4.5), puro e síncrono. Aritmética em wei via `@/lib/money`.
 * Ordem: rede efetiva → rede da linha e da carteira (`CHAIN_MISMATCH`) → estoque e preço → subtotal → cupom → taxa →
 * total → EMPTY_CART / WALLET_REQUIRED → `isPurchasable`.
 */

export interface QuoteWallet {
  walletId: string | null
  walletKey: string
  network: Network
}

export interface QuoteInput {
  state: MockDbState
  cart: CartRecord | undefined
  requestedNetwork: Network | undefined
  wallet: QuoteWallet | null
  nowMs: number
}

/** A cotação sem o que é decidido na persistência (id, datas, hash). */
export type QuoteCore = Omit<Quote, 'id' | 'ownerKey' | 'createdAt' | 'expiresAt' | 'hash'>

const issue = (
  code: QuoteIssue['code'],
  severity: QuoteIssue['severity'],
  itemId: string | null,
  message: string,
  extra: Partial<Pick<QuoteIssue, 'target' | 'details'>> = {},
): QuoteIssue => ({ code, severity, itemId, message, ...extra })

const isBlocking = (candidate: QuoteIssue): boolean => candidate.severity === 'blocking'

function effectiveNetwork(
  requested: Network | undefined,
  wallet: QuoteWallet | null,
  chains: readonly Network[],
): { network: Network | null; mixedCart: boolean } {
  if (requested) return { network: requested, mixedCart: false }
  if (wallet) return { network: wallet.network, mixedCart: false }
  const distinct = [...new Set(chains)]
  if (distinct.length > 1) return { network: null, mixedCart: true }
  return { network: distinct[0] ?? null, mixedCart: false }
}

function buildLines(input: QuoteInput, network: Network | null): QuoteLine[] {
  const lines: QuoteLine[] = []
  for (const item of input.cart?.items ?? []) {
    if (item.lockedByOrderId !== null) continue
    const found = findEditionOf(input.state, item.nftId, item.editionId)
    const image = found?.nft.images[0]
    if (!found || !image) continue
    const { nft, edition } = found
    const price = currentPrice(edition)
    const unitPrice = price ?? item.priceAtAdd
    const issues: QuoteIssue[] = []

    if (network !== null && nft.chain !== network) {
      issues.push(
        issue(
          'CHAIN_MISMATCH',
          'blocking',
          item.id,
          `Esta obra está na rede ${nft.chain}, e o pagamento é em ${network}.`,
          {
            target: 'line',
          },
        ),
      )
    }
    if (price === null) {
      issues.push(
        issue('EDITION_UNAVAILABLE', 'blocking', item.id, 'Esta edição não está disponível.'),
      )
    } else if (edition.available === 0) {
      issues.push(issue('OUT_OF_STOCK', 'blocking', item.id, 'Edição esgotada.'))
    } else if (item.quantity > edition.available) {
      issues.push(
        issue(
          'QUANTITY_EXCEEDS_AVAILABLE',
          'blocking',
          item.id,
          `Restam apenas ${String(edition.available)} unidade(s).`,
          {
            details: { available: edition.available },
          },
        ),
      )
    }
    if (price !== null && compare(parse(price), parse(item.priceAtAdd)) !== 0) {
      issues.push(
        issue(
          'PRICE_CHANGED',
          'warning',
          item.id,
          `O preço mudou de ${item.priceAtAdd} para ${price} ETH.`,
          {
            details: { from: item.priceAtAdd, to: price },
          },
        ),
      )
    }
    lines.push({
      itemId: item.id,
      nftId: nft.id,
      editionId: edition.id,
      nftVersion: nft.version,
      name: nft.name,
      editionLabel: edition.label,
      image,
      chain: nft.chain,
      quantity: item.quantity,
      unitPrice,
      lineTotal: toDecimalString(mulInt(parse(unitPrice), item.quantity)),
      available: edition.available,
      issues,
    })
  }
  return lines
}

function applyCoupon(
  input: QuoteInput,
  subtotal: bigint,
): { coupon: Quote['coupon']; discount: bigint; issues: QuoteIssue[] } {
  const code = input.cart?.couponCode
  const record = code ? getOwn(input.state.coupons, code) : undefined
  if (!record) return { coupon: null, discount: 0n, issues: [] }
  const base = { code: record.code, kind: record.kind, value: record.value }

  if (input.nowMs >= Date.parse(record.expiresAt)) {
    return {
      coupon: { ...base, status: 'expired' },
      discount: 0n,
      issues: [
        issue('COUPON_EXPIRED', 'warning', null, 'O cupom expirou e o desconto foi removido.'),
      ],
    }
  }
  if (record.minSubtotal !== null && compare(subtotal, parse(record.minSubtotal)) < 0) {
    return {
      coupon: { ...base, status: 'min_subtotal_not_met' },
      discount: 0n,
      issues: [
        issue('COUPON_MIN_SUBTOTAL', 'warning', null, 'O subtotal não atinge o mínimo do cupom.', {
          details: { minSubtotal: record.minSubtotal },
        }),
      ],
    }
  }
  const raw =
    record.kind === 'percent'
      ? percentFloor(subtotal, record.value)
      : compare(parse(record.value), subtotal) < 0
        ? parse(record.value)
        : subtotal
  return { coupon: { ...base, status: 'applied' }, discount: raw, issues: [] }
}

export function computeQuoteCore(input: QuoteInput): QuoteCore {
  const unlocked = (input.cart?.items ?? []).filter((item) => item.lockedByOrderId === null)
  const chains = unlocked.flatMap((item) => {
    const chain = getOwn(input.state.nfts, item.nftId)?.chain
    return chain ? [chain] : []
  })
  const { network, mixedCart } = effectiveNetwork(input.requestedNetwork, input.wallet, chains)
  const lines = buildLines(input, network)

  const subtotal = lines.reduce((sum, line) => add(sum, parse(line.lineTotal)), 0n)
  const { coupon, discount, issues: couponIssues } = applyCoupon(input, subtotal)
  const fee = network !== null && lines.length > 0 ? parse(NETWORK_FEES[network]) : 0n
  const total = add(sub(subtotal, discount), fee)

  const issues: QuoteIssue[] = []
  if (mixedCart) {
    issues.push(
      issue('CHAIN_MISMATCH', 'blocking', null, 'O carrinho mistura obras de redes diferentes.', {
        target: 'cart',
      }),
    )
  }
  if (input.wallet && network !== null && input.wallet.network !== network) {
    issues.push(
      issue(
        'CHAIN_MISMATCH',
        'blocking',
        null,
        `A carteira está em ${input.wallet.network}, e o pagamento é em ${network}.`,
        {
          target: 'wallet',
          details: { network, walletNetwork: input.wallet.network },
        },
      ),
    )
  }
  issues.push(...couponIssues)
  if (lines.length === 0)
    issues.push(issue('EMPTY_CART', 'blocking', null, 'O carrinho está vazio.'))
  if (!input.wallet) issues.push(issue('WALLET_REQUIRED', 'info', null, 'Selecione uma carteira.'))

  const blocking = issues.some(isBlocking) || lines.some((line) => line.issues.some(isBlocking))
  return {
    cartVersion: input.cart?.version ?? 0,
    network,
    walletId: input.wallet?.walletId ?? null,
    walletKey: input.wallet?.walletKey ?? null,
    lines,
    subtotal: toDecimalString(subtotal),
    discount: toDecimalString(discount),
    networkFee: toDecimalString(fee),
    total: toDecimalString(total),
    coupon,
    issues,
    isPurchasable: input.wallet !== null && network !== null && !blocking,
  }
}

/** Linhas de uma cotação cuja rede difere da `network` (para `details.itemIds` do 409). */
export function mismatchedItemIds(core: Pick<QuoteCore, 'lines'>, network: Network): string[] {
  return core.lines.filter((line) => line.chain !== network).map((line) => line.itemId)
}
