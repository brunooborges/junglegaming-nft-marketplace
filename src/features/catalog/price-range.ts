import { WEI_PER_ETH, format, parse, toDecimalString } from '@/lib/money'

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

export function boundsToSteps(range: { min: string; max: string }): PriceBounds {
  return { minStep: floorSteps(parse(range.min)), maxStep: ceilSteps(parse(range.max)) }
}

export function stepsToDecimal(step: number): string {
  return toDecimalString(BigInt(step) * STEP_WEI)
}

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

export function stepsToPriceFilter(low: number, high: number, bounds: PriceBounds): PriceFilter {
  return {
    priceMin: low <= bounds.minStep ? undefined : stepsToDecimal(low),
    priceMax: high >= bounds.maxStep ? undefined : stepsToDecimal(high),
  }
}

function stepsToDisplay(step: number): string {
  return format(BigInt(step) * STEP_WEI)
}

export function formatPriceStep(step: number): string {
  return `${stepsToDisplay(step)} ETH`
}

export function formatPriceRangeLabel(low: number, high: number): string {
  return `Preço: ${stepsToDisplay(low)} - ${stepsToDisplay(high)} ETH`
}
