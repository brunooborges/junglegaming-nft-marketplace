import { describe, expect, it } from 'vitest'
import { pageWindow } from './pagination'

describe('pageWindow', () => {
  it('is empty when there is nothing to paginate', () => {
    expect(pageWindow(1, 0)).toEqual([])
  })

  it('lists every page when they all fit', () => {
    expect(pageWindow(1, 1)).toEqual([1])
    expect(pageWindow(1, 4)).toEqual([1, 2, 3, 4])
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('collapses the tail behind a gap near the start', () => {
    expect(pageWindow(1, 40)).toEqual([1, 2, 3, 4, 5, 'gap', 40])
    expect(pageWindow(4, 40)).toEqual([1, 2, 3, 4, 5, 'gap', 40])
  })

  it('collapses the head behind a gap near the end', () => {
    expect(pageWindow(40, 40)).toEqual([1, 'gap', 36, 37, 38, 39, 40])
    expect(pageWindow(37, 40)).toEqual([1, 'gap', 36, 37, 38, 39, 40])
  })

  it('keeps both ends and the neighbours in the middle', () => {
    expect(pageWindow(20, 40)).toEqual([1, 'gap', 19, 20, 21, 'gap', 40])
  })

  it('always has the current page and a constant size once it overflows', () => {
    for (let page = 1; page <= 40; page += 1) {
      const window = pageWindow(page, 40)
      expect(window).toContain(page)
      expect(window).toHaveLength(7)
    }
  })

  it('never repeats a page number', () => {
    const numbers = pageWindow(20, 40).filter((item) => item !== 'gap')
    expect(new Set(numbers).size).toBe(numbers.length)
  })
})
