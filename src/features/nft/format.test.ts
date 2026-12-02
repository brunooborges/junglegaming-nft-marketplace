import { describe, expect, it } from 'vitest'
import { formatEth, formatLineTotal, formatRatingAverage, ratingCountLabel } from './format'

describe('formatEth', () => {
  it('uses the money formatter, minimum two decimals', () => {
    expect(formatEth('1.2')).toBe('1.20 ETH')
    expect(formatEth('0.08')).toBe('0.08 ETH')
  })
})

describe('formatLineTotal', () => {
  it('multiplies in wei, without float drift', () => {
    expect(formatLineTotal('0.1', 3)).toBe('0.30 ETH')
    expect(formatLineTotal('0.000001', 7)).toBe('0.000007 ETH')
    expect(formatLineTotal('1.19', 1)).toBe('1.19 ETH')
  })
})

describe('rating labels', () => {
  it('shows the average with one decimal', () => {
    expect(formatRatingAverage(4.8)).toBe('4.8')
    expect(formatRatingAverage(4)).toBe('4.0')
  })

  it('pluralizes the count', () => {
    expect(ratingCountLabel(19)).toBe('19 avaliações de colecionadores')
    expect(ratingCountLabel(1)).toBe('1 avaliação de colecionadores')
    expect(ratingCountLabel(0)).toBe('0 avaliações de colecionadores')
  })
})
