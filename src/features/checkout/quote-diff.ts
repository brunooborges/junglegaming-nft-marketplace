import type { Quote } from '@/contracts'
import { format, parse } from '@/lib/money'

const eth = (value: string): string => `${format(parse(value))} ETH`

export function needsReconfirmation(confirmed: Quote, next: Quote): boolean {
  return confirmed.hash !== next.hash
}

export function isSameTarget(a: Quote, b: Quote): boolean {
  return a.network === b.network && a.walletKey === b.walletKey
}

export function describeQuoteChanges(before: Quote, after: Quote): string[] {
  const messages: string[] = []
  const previous = new Map(before.lines.map((entry) => [entry.itemId, entry]))
  const current = new Set(after.lines.map((entry) => entry.itemId))

  for (const entry of after.lines) {
    const old = previous.get(entry.itemId)
    if (old === undefined) continue
    if (old.unitPrice !== entry.unitPrice) {
      messages.push(
        `O preço de "${entry.name}" mudou de ${eth(old.unitPrice)} para ${eth(entry.unitPrice)}.`,
      )
    }
    if (old.available !== entry.available) {
      const rest = entry.available === 0 ? 'esgotado' : `restam ${String(entry.available)}`
      messages.push(`A disponibilidade de "${entry.name}" mudou: ${rest}.`)
    }
  }
  for (const entry of before.lines) {
    if (!current.has(entry.itemId)) messages.push(`"${entry.name}" saiu da cotação.`)
  }
  if (before.networkFee !== after.networkFee) {
    messages.push(
      `A taxa de rede mudou de ${eth(before.networkFee)} para ${eth(after.networkFee)}.`,
    )
  }
  if (before.discount !== after.discount) {
    messages.push(`O desconto mudou de ${eth(before.discount)} para ${eth(after.discount)}.`)
  }
  if (before.total !== after.total) {
    messages.push(`O total mudou de ${eth(before.total)} para ${eth(after.total)}.`)
  }
  return messages.length > 0
    ? messages
    : ['Os valores da compra mudaram. Confira antes de confirmar.']
}
