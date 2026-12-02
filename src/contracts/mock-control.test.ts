import { describe, expect, it } from 'vitest'
import {
  MockPatchNftRequestSchema,
  MockResetRequestSchema,
  MockSettleOrderRequestSchema,
  MockStateSchema,
  SCENARIO_IDS,
  ScenarioIdSchema,
} from './mock-control'

describe('mock control contracts', () => {
  it('lists the 21 scenario ids of docs/contracts.md §7 once', () => {
    expect(SCENARIO_IDS).toHaveLength(21)
    expect(new Set(SCENARIO_IDS).size).toBe(21)
    expect(ScenarioIdSchema.safeParse('nao-existe').success).toBe(false)
  })

  it('accepts MOCK-2 state with the additive available list (S5-Q2)', () => {
    const state = {
      scenarios: ['slow'],
      seedVersion: 1,
      now: '2026-06-01T12:00:00.000Z',
      available: [...SCENARIO_IDS],
    }

    expect(MockStateSchema.parse(state).available).toHaveLength(21)
    expect(MockStateSchema.safeParse({ ...state, available: undefined }).success).toBe(false)
  })

  it('treats scenarios as optional on reset', () => {
    expect(MockResetRequestSchema.safeParse({}).success).toBe(true)
    expect(MockResetRequestSchema.safeParse({ scenarios: ['bogus'] }).success).toBe(false)
  })

  it('requires at least one edition on MOCK-4 and a terminal status on MOCK-5', () => {
    expect(MockPatchNftRequestSchema.safeParse({ editions: [] }).success).toBe(false)
    expect(MockSettleOrderRequestSchema.safeParse({ status: 'pending' }).success).toBe(false)
    expect(MockSettleOrderRequestSchema.safeParse({ status: 'declined' }).success).toBe(true)
  })
})
