import { format, parse } from '@/lib/money'

/** Preço de listagem para a UI: o formatador de dinheiro (ARCHITECTURE.md §12) + a moeda. */
export function formatPrice(price: string): string {
  return `${format(parse(price))} ETH`
}
