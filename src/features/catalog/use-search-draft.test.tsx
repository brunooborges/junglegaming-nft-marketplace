import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEARCH_DEBOUNCE_MS, useSearchDraft } from './use-search-draft'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useSearchDraft', () => {
  it('starts with the URL text', () => {
    const { result } = renderHook(() => useSearchDraft('ape', vi.fn()))

    expect(result.current.draft).toBe('ape')
  })

  it('starts empty without a URL text', () => {
    const { result } = renderHook(() => useSearchDraft(undefined, vi.fn()))

    expect(result.current.draft).toBe('')
  })

  it('commits the trimmed draft once, after the debounce, restarting the timer on each key', () => {
    const commit = vi.fn()
    const { result } = renderHook(() => useSearchDraft(undefined, commit))

    act(() => {
      result.current.setDraft('a')
    })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 10)
    })
    act(() => {
      result.current.setDraft(' ap ')
    })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 10)
    })
    expect(commit).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(10)
    })

    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenCalledWith('ap')
  })

  it('commits an empty string when the field is cleared', () => {
    const commit = vi.fn()
    const { result } = renderHook(() => useSearchDraft('ape', commit))

    act(() => {
      result.current.setDraft('')
    })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    })

    expect(commit).toHaveBeenCalledWith('')
  })

  it('commits immediately and cancels the pending timer', () => {
    const commit = vi.fn()
    const { result } = renderHook(() => useSearchDraft(undefined, commit))

    act(() => {
      result.current.setDraft('macaco')
    })
    act(() => {
      result.current.commitNow()
    })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2)
    })

    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenCalledWith('macaco')
  })

  it('does not rewrite what the user is typing when its own commit comes back through the URL', () => {
    const commit = vi.fn()
    const { result, rerender } = renderHook(({ q }) => useSearchDraft(q, commit), {
      initialProps: { q: undefined as string | undefined },
    })

    act(() => {
      result.current.setDraft('ape ')
    })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    })
    rerender({ q: 'ape' })

    expect(result.current.draft).toBe('ape ')
  })

  it('resyncs the draft and cancels the pending commit when the URL changes from outside', () => {
    const commit = vi.fn()
    const { result, rerender } = renderHook<
      ReturnType<typeof useSearchDraft>,
      { q: string | undefined }
    >(({ q }) => useSearchDraft(q, commit), { initialProps: { q: 'ape' } })

    act(() => {
      result.current.setDraft('gorila')
    })
    rerender({ q: undefined })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2)
    })

    expect(result.current.draft).toBe('')
    expect(commit).not.toHaveBeenCalled()
  })

  it('cancels the pending commit when the location changes for any other reason', () => {
    const commit = vi.fn()
    const { result, rerender } = renderHook(
      ({ key }) => useSearchDraft('ape', commit, { locationKey: key }),
      { initialProps: { key: '/?q=ape' } },
    )

    act(() => {
      result.current.setDraft('gorila')
    })
    rerender({ key: '/?q=ape&page=2' })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2)
    })

    expect(commit).not.toHaveBeenCalled()
    expect(result.current.draft).toBe('gorila')
  })

  it('keeps typing alive when the location change is just the echo of its own commit', () => {
    const commit = vi.fn()
    const { result, rerender } = renderHook(
      ({ q, key }) => useSearchDraft(q, commit, { locationKey: key }),
      { initialProps: { q: undefined as string | undefined, key: '/' } },
    )

    act(() => {
      result.current.setDraft('a')
    })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    })
    act(() => {
      result.current.setDraft('ab')
    })
    rerender({ q: 'a', key: '/?q=a' })
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
    })

    expect(commit).toHaveBeenNthCalledWith(1, 'a')
    expect(commit).toHaveBeenNthCalledWith(2, 'ab')
  })

  it('does not commit after unmount', () => {
    const commit = vi.fn()
    const { result, unmount } = renderHook(() => useSearchDraft(undefined, commit))

    act(() => {
      result.current.setDraft('ape')
    })
    unmount()
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2)
    })

    expect(commit).not.toHaveBeenCalled()
  })
})
