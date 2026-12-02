import type { Cart, CartIssue } from '@/contracts'
import { format, parse } from '@/lib/money'

/** Aviso de mudança de preço ou disponibilidade de uma linha (S11: aviso inline + live region). */
export interface CartChange {
  itemId: string
  kind: 'price' | 'availability'
  message: string
}

const eth = (value: string): string => `${format(parse(value))} ETH`

/**
 * Compara duas leituras do carrinho do mesmo dono e descreve o que MUDOU no servidor (preço atual
 * ou estoque). Só linhas presentes nas duas leituras contam; a quantidade é do usuário e não é uma
 * mudança. Só formata, não faz conta de dinheiro.
 */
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

/** Texto de uma pendência calculada pelo servidor para a linha (por `code`, nunca pelo texto). */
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
