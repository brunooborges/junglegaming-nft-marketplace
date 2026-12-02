import { WEI_PER_ETH, format, parse, toDecimalString } from '@/lib/money'

/**
 * Faixa de preço do filtro (S8-p). O slider anda em passos inteiros de 0,01 ETH; os passos são
 * calculados em `bigint` (nada de float) e a URL e a API carregam a `DecimalString` canônica.
 */

/** 0,01 ETH em wei. */
const STEP_WEI = WEI_PER_ETH / 100n

export interface PriceBounds {
  minStep: number
  maxStep: number
}

export interface PriceFilter {
  priceMin: string | undefined
  priceMax: string | undefined
}

function floorSteps(wei: bigint): number {
  return Number(wei / STEP_WEI)
}

function ceilSteps(wei: bigint): number {
  return Number((wei + STEP_WEI - 1n) / STEP_WEI)
}

/** Os limites das facets (CAT-1) em passos inteiros, alargados para caber o mínimo e o máximo reais. */
export function boundsToSteps(range: { min: string; max: string }): PriceBounds {
  return { minStep: floorSteps(parse(range.min)), maxStep: ceilSteps(parse(range.max)) }
}

export function stepsToDecimal(step: number): string {
  return toDecimalString(BigInt(step) * STEP_WEI)
}

/**
 * Passo do valor da URL. Valor ausente usa o limite do lado pedido; fora da faixa é preso a ela;
 * entre dois passos arredonda para fora (o mínimo desce, o máximo sobe), nunca excluindo resultados.
 */
export function decimalToSteps(
  value: string | undefined,
  bounds: PriceBounds,
  side: 'min' | 'max',
): number {
  if (value === undefined) return side === 'min' ? bounds.minStep : bounds.maxStep
  const wei = parse(value)
  const step = side === 'min' ? floorSteps(wei) : ceilSteps(wei)
  return Math.min(Math.max(step, bounds.minStep), bounds.maxStep)
}

/** Um limite igual ao da faixa inteira não filtra nada: sai da URL (`undefined`). */
export function stepsToPriceFilter(low: number, high: number, bounds: PriceBounds): PriceFilter {
  return {
    priceMin: low <= bounds.minStep ? undefined : stepsToDecimal(low),
    priceMax: high >= bounds.maxStep ? undefined : stepsToDecimal(high),
  }
}

function stepsToDisplay(step: number): string {
  return format(BigInt(step) * STEP_WEI)
}

/** "Preço: 0.02 - 12.30 ETH": o mesmo formatador do dinheiro (ARCHITECTURE.md §12) dos cartões. */
export function formatPriceRangeLabel(low: number, high: number): string {
  return `Preço: ${stepsToDisplay(low)} - ${stepsToDisplay(high)} ETH`
}
