import type { Network } from '@/contracts'
import { format, mulInt, parse } from '@/lib/money'

export const NETWORK_LABELS: Record<Network, string> = {
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  solana: 'Solana',
}

export function formatEth(price: string): string {
  return `${format(parse(price))} ETH`
}

export function formatLineTotal(unitPrice: string, quantity: number): string {
  return `${format(mulInt(parse(unitPrice), quantity))} ETH`
}

export function formatRatingAverage(average: number): string {
  return average.toFixed(1)
}

export function ratingCountLabel(count: number): string {
  return `${String(count)} ${count === 1 ? 'avaliação' : 'avaliações'} de colecionadores`
}
