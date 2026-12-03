import type { Edition } from '@/contracts'
import { compare, parse } from '@/lib/money'

const MAX_QUANTITY = 99
const MAX_STARS = 5

export function isEditionSelectable(edition: Edition): boolean {
  return edition.status === 'available' && edition.available > 0 && edition.price !== null
}

export function editionUnavailability(edition: Edition): string | null {
  if (isEditionSelectable(edition)) return null
  if (edition.status === 'sold_out' || edition.available === 0) return 'Esgotada'
  if (edition.unavailableReason === 'PAUSED') return 'Vendas pausadas'
  if (edition.unavailableReason === 'NOT_OFFERED') return 'Não oferecida para este NFT'
  return 'Indisponível'
}

export function pickDefaultEdition(editions: readonly Edition[]): Edition | null {
  let best: { edition: Edition; wei: bigint } | null = null
  for (const edition of editions) {
    if (!isEditionSelectable(edition) || edition.price === null) continue
    const wei = parse(edition.price)
    if (best === null || compare(wei, best.wei) < 0) best = { edition, wei }
  }
  return best?.edition ?? null
}

export function maxQuantity(edition: Edition | null): number {
  if (edition === null || !isEditionSelectable(edition)) return 0
  return Math.min(edition.available, edition.maxPerOrder, MAX_QUANTITY)
}

export function clampQuantity(quantity: number, edition: Edition | null): number {
  const whole = Number.isFinite(quantity) ? Math.floor(quantity) : 1
  const cap = Math.max(maxQuantity(edition), 1)
  return Math.min(Math.max(whole, 1), cap)
}

export function ratingStars(average: number): number {
  if (!Number.isFinite(average)) return 0
  return Math.min(Math.max(Math.round(average), 0), MAX_STARS)
}

export function quantityLimitNote(edition: Edition | null): string | null {
  if (edition === null || !isEditionSelectable(edition)) return null
  const cap = maxQuantity(edition)
  if (cap === edition.available && edition.available < edition.maxPerOrder) {
    return `Estoque limitado a ${String(cap)} ${cap === 1 ? 'unidade' : 'unidades'}`
  }
  return `Máximo de ${String(cap)} por pedido`
}
