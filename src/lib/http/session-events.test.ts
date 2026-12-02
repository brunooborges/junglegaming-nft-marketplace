import { afterEach, describe, expect, it, vi } from 'vitest'
import { emitSessionExpired, onSessionExpired, type SessionExpiredEvent } from './session-events'

const event: SessionExpiredEvent = {
  code: 'SESSION_EXPIRED',
  requestId: 'req-1',
  token: 'tok',
}

describe('session events', () => {
  const unsubscribers: (() => void)[] = []

  afterEach(() => {
    unsubscribers.splice(0).forEach((unsubscribe) => {
      unsubscribe()
    })
    vi.restoreAllMocks()
  })

  function subscribe(listener: (e: SessionExpiredEvent) => void): () => void {
    const unsubscribe = onSessionExpired(listener)
    unsubscribers.push(unsubscribe)
    return unsubscribe
  }

  it('delivers the event to every subscriber', () => {
    const first = vi.fn()
    const second = vi.fn()
    subscribe(first)
    subscribe(second)

    emitSessionExpired(event)

    expect(first).toHaveBeenCalledWith(event)
    expect(second).toHaveBeenCalledWith(event)
  })

  it('stops delivering after unsubscribe, and unsubscribing twice is harmless', () => {
    const listener = vi.fn()
    const unsubscribe = subscribe(listener)

    unsubscribe()
    unsubscribe()
    emitSessionExpired(event)

    expect(listener).not.toHaveBeenCalled()
  })

  it('does nothing when there are no subscribers', () => {
    expect(() => {
      emitSessionExpired(event)
    }).not.toThrow()
  })

  it('isolates a throwing listener so the others still run', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const after = vi.fn()
    subscribe(() => {
      throw new Error('listener bug')
    })
    subscribe(after)

    expect(() => {
      emitSessionExpired(event)
    }).not.toThrow()

    expect(after).toHaveBeenCalledWith(event)
    expect(consoleError).toHaveBeenCalled()
  })

  it('allows a listener to unsubscribe itself while being notified', () => {
    const calls: string[] = []
    const stop = subscribe(() => {
      calls.push('first')
      stop()
    })
    subscribe(() => {
      calls.push('second')
    })

    emitSessionExpired(event)
    emitSessionExpired(event)

    expect(calls).toEqual(['first', 'second', 'second'])
  })
})
