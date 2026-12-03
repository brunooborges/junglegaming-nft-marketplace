import { format, parse } from '@/lib/money'

export function formatPrice(price: string): string {
  return `${format(parse(price))} ETH`
}
