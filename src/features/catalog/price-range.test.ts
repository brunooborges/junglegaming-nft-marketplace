import { describe, expect, it } from 'vitest'
import {
  boundsToSteps,
  decimalToSteps,
  formatPriceRangeLabel,
  formatPriceStep,
  stepsToDecimal,
  stepsToPriceFilter,
} from './price-range'

const FACET_RANGE = { min: '0.02', max: '12.3' }
const BOUNDS = boundsToSteps(FACET_RANGE)

describe('boundsToSteps', () => {
  it('turns the facet range into integer steps of 0.01 ETH, without floats', () => {
    expect(BOUNDS).toEqual({ minStep: 2, maxStep: 1230 })
  })

  it('widens to whole steps so the real minimum and maximum stay reachable', () => {
    expect(boundsToSteps({ min: '0.025', max: '1.234' })).toEqual({ minStep: 2, maxStep: 124 })
  })

  it('handles equal bounds', () => {
    expect(boundsToSteps({ min: '1', max: '1' })).toEqual({ minStep: 100, maxStep: 100 })
  })
})

describe('stepsToDecimal', () => {
  it('writes the canonical decimal string used by the URL and the API', () => {
    expect(stepsToDecimal(2)).toBe('0.02')
    expect(stepsToDecimal(1230)).toBe('12.3')
    expect(stepsToDecimal(100)).toBe('1')
    expect(stepsToDecimal(0)).toBe('0')
  })
})

describe('decimalToSteps', () => {
  it('round-trips every step in range', () => {
    for (let step = BOUNDS.minStep; step <= BOUNDS.maxStep; step += 1) {
      expect(decimalToSteps(stepsToDecimal(step), BOUNDS, 'min')).toBe(step)
    }
  })

  it('falls back to the bound when the value is absent', () => {
    expect(decimalToSteps(undefined, BOUNDS, 'min')).toBe(2)
    expect(decimalToSteps(undefined, BOUNDS, 'max')).toBe(1230)
  })

  it('clamps values outside the facet range', () => {
    expect(decimalToSteps('0.001', BOUNDS, 'min')).toBe(2)
    expect(decimalToSteps('99', BOUNDS, 'max')).toBe(1230)
  })

  it('rounds a hand-typed value in between steps outwards (lower floors, upper ceils)', () => {
    expect(decimalToSteps('1.234', BOUNDS, 'min')).toBe(123)
    expect(decimalToSteps('1.231', BOUNDS, 'max')).toBe(124)
  })
})

describe('stepsToPriceFilter', () => {
  it('writes both bounds when the selection narrows the range', () => {
    expect(stepsToPriceFilter(50, 300, BOUNDS)).toEqual({ priceMin: '0.5', priceMax: '3' })
  })

  it('clears a bound that equals the facet bound', () => {
    expect(stepsToPriceFilter(2, 300, BOUNDS)).toEqual({ priceMin: undefined, priceMax: '3' })
    expect(stepsToPriceFilter(50, 1230, BOUNDS)).toEqual({ priceMin: '0.5', priceMax: undefined })
    expect(stepsToPriceFilter(2, 1230, BOUNDS)).toEqual({
      priceMin: undefined,
      priceMax: undefined,
    })
  })
})

describe('formatPriceStep', () => {
  it('reads one slider step as ETH for assistive technology', () => {
    expect(formatPriceStep(2)).toBe('0.02 ETH')
    expect(formatPriceStep(1230)).toBe('12.30 ETH')
  })
})

describe('formatPriceRangeLabel', () => {
  it('uses the money formatter of ARCHITECTURE section 12 (dot, at least two decimals)', () => {
    expect(formatPriceRangeLabel(2, 1230)).toBe('Preço: 0.02 - 12.30 ETH')
    expect(formatPriceRangeLabel(150, 150)).toBe('Preço: 1.50 - 1.50 ETH')
  })
})
