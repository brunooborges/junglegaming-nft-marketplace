import type { Cart, CartIssue } from '@/contracts'
import { format, parse } from '@/lib/money'

export interface CartChange {
  itemId: string
  kind: 'price' | 'availability'
  message: string
}

const eth = (value: string): string => `${format(parse(value))} ETH`

export function diffCarts(previous: Cart, next: Cart): CartChange[] {
  const before = new Map(previous.items.map((item) => [item.id, item]))
  const changes: CartChange[] = []
  for (const item of next.items) {
    const old = before.get(item.id)
    if (old === undefined) continue
    const name = item.nft.name
    if (old.unitPrice !== item.unitPrice) {
      changes.push({
        itemId: item.id,
        kind: 'price',
        message:
          old.unitPrice === null || item.unitPrice === null
            ? `"${name}" não está mais disponível para compra.`
            : `O preço de "${name}" mudou de ${eth(old.unitPrice)} para ${eth(item.unitPrice)}.`,
      })
    }
    if (old.available !== item.available) {
      const rest = item.available === 0 ? 'esgotado' : `restam ${String(item.available)}`
      changes.push({
        itemId: item.id,
        kind: 'availability',
        message: `A disponibilidade de "${name}" mudou: ${rest}.`,
      })
    }
  }
  return changes
}

export function describeCartItemIssue(issue: CartIssue): string {
  switch (issue.code) {
    case 'PRICE_CHANGED': {
      const { from, to } = issue.details ?? {}
      return from !== undefined && to !== undefined
        ? `Preço alterado: de ${eth(from)} para ${eth(to)}.`
        : 'Preço alterado.'
    }
    case 'OUT_OF_STOCK':
      return 'Esgotado: remova este item para continuar.'
    case 'QUANTITY_EXCEEDS_AVAILABLE': {
      const available = issue.details?.available
      return available === undefined
        ? 'Quantidade acima do disponível: reduza a quantidade.'
        : `Só restam ${String(available)}: reduza a quantidade.`
    }
    case 'EDITION_UNAVAILABLE':
      return 'Edição indisponível: remova este item para continuar.'
  }
}
