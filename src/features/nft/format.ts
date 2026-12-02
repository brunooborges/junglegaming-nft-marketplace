import type { Network } from '@/contracts'
import { format, mulInt, parse } from '@/lib/money'

export const NETWORK_LABELS: Record<Network, string> = {
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  solana: 'Solana',
}

/** Valor em ETH para a UI (§12 do ARCHITECTURE.md): o mesmo formatador do catálogo. */
export function formatEth(price: string): string {
  return `${format(parse(price))} ETH`
}

/** Preço de uma linha (`quantity` × preço unitário), em `bigint` wei: nunca `number`. */
export function formatLineTotal(unitPrice: string, quantity: number): string {
  return `${format(mulInt(parse(unitPrice), quantity))} ETH`
}

/** Nota média com uma casa (ponto decimal, como os preços: FG24). */
export function formatRatingAverage(average: number): string {
  return average.toFixed(1)
}

export function ratingCountLabel(count: number): string {
  return `${String(count)} ${count === 1 ? 'avaliação' : 'avaliações'} de colecionadores`
}
