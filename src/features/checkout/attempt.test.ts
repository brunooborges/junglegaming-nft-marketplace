import { describe, expect, it } from 'vitest'
import type { CreateOrderRequest } from '@/contracts'
import {
  beginAttempt,
  markOrder,
  markResolved,
  markSubmitted,
  releaseAttempt,
  type Attempt,
} from './attempt'

const request: CreateOrderRequest = {
  quoteId: 'qt_1',
  wallet: { kind: 'saved', walletId: 'wal_a_primary' },
  connectionId: 'wc_1',
  network: 'ethereum',
  collector: {
    displayName: 'Ana Ribeiro',
    username: 'anaribeiro',
    profileName: 'Ana R.',
    email: 'ana@kurio.test',
    ensName: 'ana.eth',
    referralCode: 'KURIO-2026',
  },
}

const keys = (...values: string[]) => {
  const queue = [...values]
  return () => queue.shift() ?? 'exhausted'
}

describe('beginAttempt (contracts §5.1)', () => {
  it('opens a review attempt with a new key when there is none', () => {
    expect(beginAttempt(null, { id: 'qt_1', hash: 'h1' }, keys('key-1'))).toEqual({
      idempotencyKey: 'key-1',
      quoteId: 'qt_1',
      quoteHash: 'h1',
      state: 'review',
      orderId: null,
      request: null,
    })
  })

  it('keeps the key while the same quote is under review', () => {
    const first = beginAttempt(null, { id: 'qt_1', hash: 'h1' }, keys('key-1'))
    expect(beginAttempt(first, { id: 'qt_1', hash: 'h1' }, keys('key-2'))).toBe(first)
  })

  it('creates a new key only when the quote id changes while in review', () => {
    const first = beginAttempt(null, { id: 'qt_1', hash: 'h1' }, keys('key-1'))
    const next = beginAttempt(first, { id: 'qt_2', hash: 'h2' }, keys('key-2'))
    expect(next.idempotencyKey).toBe('key-2')
    expect(next.quoteId).toBe('qt_2')
  })

  it('freezes a submitted attempt: neither a new quote nor an nft.updated changes the key', () => {
    const submitted = markSubmitted(
      beginAttempt(null, { id: 'qt_1', hash: 'h1' }, keys('key-1')),
      request,
    )
    expect(beginAttempt(submitted, { id: 'qt_9', hash: 'h9' }, keys('key-2'))).toBe(submitted)
  })

  it('starts over after a resolved attempt (a new purchase is a new key)', () => {
    const resolved = markResolved(
      markOrder(
        markSubmitted(beginAttempt(null, { id: 'qt_1', hash: 'h1' }, keys('k1')), request),
        'ord_1',
      ),
    )
    expect(beginAttempt(resolved, { id: 'qt_1', hash: 'h1' }, keys('key-2')).idempotencyKey).toBe(
      'key-2',
    )
  })
})

describe('attempt transitions', () => {
  const base: Attempt = {
    idempotencyKey: 'key-1',
    quoteId: 'qt_1',
    quoteHash: 'h1',
    state: 'review',
    orderId: null,
    request: null,
  }

  it('marks the attempt submitted with the frozen request', () => {
    expect(markSubmitted(base, request)).toMatchObject({ state: 'submitted', request })
  })

  it('records the order id without leaving the submitted state', () => {
    const submitted = markSubmitted(base, request)
    expect(markOrder(submitted, 'ord_9')).toMatchObject({ state: 'submitted', orderId: 'ord_9' })
  })

  it('releases a refused attempt back to review keeping the key, dropping the frozen request', () => {
    const released = releaseAttempt(markSubmitted(base, request))
    expect(released).toMatchObject({
      state: 'review',
      request: null,
      orderId: null,
      idempotencyKey: 'key-1',
    })
  })

  it('resolves an attempt', () => {
    expect(markResolved(base).state).toBe('resolved')
  })
})
