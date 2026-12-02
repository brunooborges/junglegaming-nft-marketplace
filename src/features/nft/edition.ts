import type { Edition } from '@/contracts'
import { compare, parse } from '@/lib/money'

/** Limite de quantidade do contrato (`QuantitySchema`). */
const MAX_QUANTITY = 99
const MAX_STARS = 5

/** Uma edição só pode ser comprada com status disponível, estoque e preço. */
export function isEditionSelectable(edition: Edition): boolean {
  return edition.status === 'available' && edition.available > 0 && edition.price !== null
}

/** Motivo (pt-BR) de uma edição não poder ser escolhida; `null` se pode. */
export function editionUnavailability(edition: Edition): string | null {
  if (isEditionSelectable(edition)) return null
  if (edition.status === 'sold_out' || edition.available === 0) return 'Esgotada'
  if (edition.unavailableReason === 'PAUSED') return 'Vendas pausadas'
  if (edition.unavailableReason === 'NOT_OFFERED') return 'Não oferecida para este NFT'
  return 'Indisponível'
}

/** Edição inicial: a de menor preço entre as compráveis (o mesmo critério do preço de listagem). */
export function pickDefaultEdition(editions: readonly Edition[]): Edition | null {
  let best: { edition: Edition; wei: bigint } | null = null
  for (const edition of editions) {
    if (!isEditionSelectable(edition) || edition.price === null) continue
    const wei = parse(edition.price)
    if (best === null || compare(wei, best.wei) < 0) best = { edition, wei }
  }
  return best?.edition ?? null
}

/** Quantidade máxima por pedido: o menor entre estoque, limite por pedido e o teto do contrato. */
export function maxQuantity(edition: Edition | null): number {
  if (edition === null || !isEditionSelectable(edition)) return 0
  return Math.min(edition.available, edition.maxPerOrder, MAX_QUANTITY)
}

/** Quantidade inteira entre 1 e o limite da edição (1 sem edição: o controle já fica desabilitado). */
export function clampQuantity(quantity: number, edition: Edition | null): number {
  const whole = Number.isFinite(quantity) ? Math.floor(quantity) : 1
  const cap = Math.max(maxQuantity(edition), 1)
  return Math.min(Math.max(whole, 1), cap)
}

/** Estrelas cheias (0 a 5) para a nota média. */
export function ratingStars(average: number): number {
  if (!Number.isFinite(average)) return 0
  return Math.min(Math.max(Math.round(average), 0), MAX_STARS)
}

/** Por que o limite de quantidade é o que é (mostrado quando o stepper chega nele). */
export function quantityLimitNote(edition: Edition | null): string | null {
  if (edition === null || !isEditionSelectable(edition)) return null
  const cap = maxQuantity(edition)
  if (cap === edition.available && edition.available < edition.maxPerOrder) {
    return `Estoque limitado a ${String(cap)} ${cap === 1 ? 'unidade' : 'unidades'}`
  }
  return `Máximo de ${String(cap)} por pedido`
}
