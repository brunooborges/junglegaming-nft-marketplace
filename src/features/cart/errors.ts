import { parseErrorDetails } from '@/contracts'
import { isApiError } from '@/lib/http/api-error'
import { format, parse } from '@/lib/money'

const FALLBACK = 'Não foi possível adicionar ao carrinho. Tente novamente.'

/** Erros de estoque/edição: o detalhe do NFT mostra números velhos e precisa ser relido. */
const STOCK_CODES: ReadonlySet<string> = new Set([
  'OUT_OF_STOCK',
  'EDITION_UNAVAILABLE',
  'QUANTITY_EXCEEDS_AVAILABLE',
])

export function isStockError(error: unknown): boolean {
  return isApiError(error) && STOCK_CODES.has(error.code)
}

/** Mensagem pt-BR para uma falha de CART-2, decidida pelo `code` (nunca pelo texto do servidor). */
export function addToCartErrorMessage(error: unknown): string {
  if (!isApiError(error)) return FALLBACK
  switch (error.code) {
    case 'OUT_OF_STOCK':
      return 'Esta edição esgotou.'
    case 'EDITION_UNAVAILABLE':
      return 'Esta edição não está disponível no momento.'
    case 'NFT_NOT_FOUND':
    case 'EDITION_NOT_FOUND':
      return 'Este NFT não está mais disponível.'
    case 'QUANTITY_EXCEEDS_AVAILABLE': {
      const details = parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', error.details)
      if (details === null) return 'Quantidade acima do disponível para esta edição.'
      const limit = Math.min(details.available, details.maxPerOrder)
      return details.inCart > 0
        ? `Você já tem ${String(details.inCart)} no carrinho e o máximo para esta edição é ${String(limit)}.`
        : `Quantidade acima do disponível: o máximo para esta edição é ${String(limit)}.`
    }
    default:
      // Rede, tempo esgotado e 5xx já trazem uma mensagem pt-BR do cliente HTTP.
      return error.kind === 'http' && error.status !== undefined && error.status < 500
        ? FALLBACK
        : error.message
  }
}

const ACTION_FALLBACK = 'Não foi possível atualizar o carrinho. Tente novamente.'

/** Falhas de edição (CART-3/4) em que o carrinho mostrado ficou velho e precisa ser relido. */
const REFRESH_CODES: ReadonlySet<string> = new Set([
  'CART_ITEM_NOT_FOUND',
  'CART_ITEM_LOCKED',
  'QUANTITY_EXCEEDS_AVAILABLE',
])

export function shouldRefreshCart(error: unknown): boolean {
  return isApiError(error) && REFRESH_CODES.has(error.code)
}

/** Mensagem pt-BR de uma falha de CART-3/CART-4, decidida pelo `code`. */
export function cartActionErrorMessage(error: unknown): string {
  if (!isApiError(error)) return ACTION_FALLBACK
  switch (error.code) {
    case 'QUANTITY_EXCEEDS_AVAILABLE': {
      const details = parseErrorDetails('QUANTITY_EXCEEDS_AVAILABLE', error.details)
      if (details === null) return 'Quantidade acima do disponível para esta edição.'
      return `Quantidade acima do disponível: o máximo é ${String(Math.min(details.available, details.maxPerOrder))}.`
    }
    case 'CART_ITEM_LOCKED':
      return 'Este item está em processamento em um pedido e não pode ser alterado.'
    case 'CART_ITEM_NOT_FOUND':
      return 'Este item já não está no carrinho.'
    default:
      return error.kind === 'network' || error.kind === 'timeout' ? error.message : ACTION_FALLBACK
  }
}

const COUPON_FALLBACK = 'Não foi possível aplicar o cupom. Tente novamente.'

/** Mensagem pt-BR de uma falha de CART-5 (aplicar cupom), decidida pelo `code`. */
export function couponErrorMessage(error: unknown): string {
  if (!isApiError(error)) return COUPON_FALLBACK
  switch (error.code) {
    case 'COUPON_INVALID':
      return 'Cupom inválido. Confira o código e tente de novo.'
    case 'COUPON_EXPIRED':
      return 'Este cupom expirou.'
    case 'COUPON_MIN_SUBTOTAL': {
      const details = parseErrorDetails('COUPON_MIN_SUBTOTAL', error.details)
      return details === null
        ? 'O subtotal do carrinho não atinge o mínimo deste cupom.'
        : `Este cupom exige um subtotal mínimo de ${format(parse(details.minSubtotal))} ETH.`
    }
    default:
      return error.kind === 'network' || error.kind === 'timeout' ? error.message : COUPON_FALLBACK
  }
}
