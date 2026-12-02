import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from './useMediaQuery'

type Listener = () => void

function stubMatchMedia(initial: boolean) {
  let matches = initial
  let subscriptions = 0
  const listeners = new Set<Listener>()
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_type: string, listener: Listener) => {
        subscriptions += 1
        listeners.add(listener)
      },
      removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
    })),
  )
  return {
    set(next: boolean) {
      matches = next
      for (const listener of [...listeners]) listener()
    },
    listeners,
    subscriptions: () => subscriptions,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useMediaQuery', () => {
  it('reads the current match on first render', () => {
    stubMatchMedia(true)

    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'))

    expect(result.current).toBe(true)
  })

  it('follows changes of the media query', () => {
    const media = stubMatchMedia(false)
    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(result.current).toBe(false)

    act(() => {
      media.set(true)
    })

    expect(result.current).toBe(true)
  })

  it('subscribes once per query, not once per render', () => {
    const media = stubMatchMedia(false)
    const { rerender } = renderHook(() => useMediaQuery('(min-width: 768px)'))

    rerender()
    rerender()

    expect(media.subscriptions()).toBe(1)
  })

  it('stops listening on unmount', () => {
    const media = stubMatchMedia(false)
    const { unmount } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(media.listeners.size).toBe(1)

    unmount()

    expect(media.listeners.size).toBe(0)
  })
})
