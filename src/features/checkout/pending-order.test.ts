import { describe, expect, it } from 'vitest'
import { pickPendingOrder } from './pending-order'
import { buildOrder } from './test-fixtures'

const older = buildOrder({ id: 'ord_old', createdAt: '2026-06-01T12:00:00.000Z' })
const newer = buildOrder({ id: 'ord_new', createdAt: '2026-06-01T12:05:00.000Z' })

describe('pickPendingOrder', () => {
  it('returns nothing when there is no pending order', () => {
    expect(pickPendingOrder([], null)).toBeUndefined()
  })

  it('prefers the order of the current attempt', () => {
    expect(pickPendingOrder([newer, older], 'ord_old')?.id).toBe('ord_old')
  })

  it('falls back to the newest pending order when the attempt has none (or it is gone)', () => {
    expect(pickPendingOrder([older, newer], null)?.id).toBe('ord_new')
    expect(pickPendingOrder([older, newer], 'ord_missing')?.id).toBe('ord_new')
  })
})
