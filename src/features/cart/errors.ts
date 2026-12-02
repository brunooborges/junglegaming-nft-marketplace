import { parseErrorDetails } from '@/contracts'
import { isApiError } from '@/lib/http/api-error'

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
