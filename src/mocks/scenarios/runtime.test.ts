import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEYS } from '@/mocks/config'
import { createMemoryStorage, type KeyValueStorage } from '@/mocks/db/persistence'
import { createDb } from '@/mocks/db/store'
import { MockHttpError } from '@/mocks/util/http-error'
import { formValidationErrors } from './registry'
import { createScenarioRuntime, normalizeScenarios, type ScenarioRuntime } from './runtime'

let storage: KeyValueStorage
let runtime: ScenarioRuntime

function create(): ScenarioRuntime {
  return createScenarioRuntime(storage, createDb({ storage }))
}

const get = { method: 'GET', routeId: 'CAT-3' }

beforeEach(() => {
  storage = createMemoryStorage()
  runtime = create()
})

describe('activation', () => {
  it('starts in the default scenario with 200 ms latency', () => {
    expect(runtime.active()).toEqual([])
    expect(runtime.latencyFor(get)).toBe(200)
    expect(runtime.gateFor(get)).toBeUndefined()
  })

  it('treats default and an empty list the same, drops duplicates and persists', () => {
    runtime.activate(['default', 'slow', 'slow'])

    expect(runtime.active()).toEqual(['slow'])
    expect(
      (JSON.parse(storage.getItem(STORAGE_KEYS.scenarios) ?? '{}') as { active: string[] }).active,
    ).toEqual(['slow'])
    expect(create().active()).toEqual(['slow'])
    runtime.activate([])
    expect(runtime.active()).toEqual([])
    expect(normalizeScenarios(['default'])).toEqual([])
  })

  it('ignores a corrupted persisted state', () => {
    storage.setItem(STORAGE_KEYS.scenarios, '{bad')
    expect(create().active()).toEqual([])
    storage.setItem(STORAGE_KEYS.scenarios, JSON.stringify({ active: ['nope'] }))
    expect(create().active()).toEqual([])
  })

  it('session-expired expires every session on activation', () => {
    const db = createDb({ storage })
    db.transaction((draft) => {
      draft.sessions.t = {
        token: 't',
        userId: 'usr_a',
        issuedAt: '2026-06-01T12:00:00.000Z',
        expiresAt: '2099-01-01T00:00:00.000Z',
      }
    })
    const rt = createScenarioRuntime(storage, db)

    rt.activate(['session-expired'])

    expect(Date.parse(db.read().sessions.t?.expiresAt ?? '')).toBeLessThanOrEqual(Date.now())
  })
})

describe('latency composition', () => {
  it('slow adds 2500 ms to GETs and POST /quotes only', () => {
    runtime.activate(['slow'])

    expect(runtime.latencyFor(get)).toBe(2700)
    expect(runtime.latencyFor({ method: 'POST', routeId: 'QUOTE-1' })).toBe(2700)
    expect(runtime.latencyFor({ method: 'POST', routeId: 'CART-2' })).toBe(200)
  })

  it('lets the last active scenario that opines win', () => {
    runtime.activate(['slow', 'timeout'])
    expect(runtime.latencyFor(get)).toBe(15_000)
    runtime.activate(['timeout', 'slow'])
    expect(runtime.latencyFor(get)).toBe(2700)
    expect(runtime.latencyFor({ method: 'GET', routeId: 'CAT-4' })).toBe(2700)
  })

  it('latency-variable follows a seeded sequence within 100..1500 that restarts on activation', () => {
    runtime.activate(['latency-variable'])
    const first = [1, 2, 3, 4, 5].map(() => runtime.latencyFor(get))
    runtime.activate(['latency-variable'])
    const second = [1, 2, 3, 4, 5].map(() => runtime.latencyFor(get))

    expect(second).toEqual(first)
    expect(first.every((ms) => ms >= 100 && ms <= 1500)).toBe(true)
    expect(new Set(first).size).toBeGreaterThan(1)
  })

  it('latency-variable resumes mid-sequence after a reload', () => {
    runtime.activate(['latency-variable'])
    runtime.latencyFor(get)
    const next = create().latencyFor(get)
    const expected = runtime.latencyFor(get)

    expect(next).toBe(expected)
  })

  it('out-of-order alternates 1500 ms and 150 ms by arrival on GET /nfts only', () => {
    runtime.activate(['out-of-order'])

    expect([1, 2, 3, 4].map(() => runtime.latencyFor(get))).toEqual([1500, 150, 1500, 150])
    expect(runtime.latencyFor({ method: 'GET', routeId: 'CAT-4' })).toBe(200)
    runtime.rearm()
    expect(runtime.latencyFor(get)).toBe(1500)
  })
})

describe('gates', () => {
  it('offline blocks every route except the mock controls', () => {
    runtime.activate(['offline'])

    expect(runtime.gateFor(get)).toBe('network')
    expect(runtime.gateFor({ method: 'POST', routeId: 'ORD-1' })).toBe('network')
    expect(runtime.gateFor({ method: 'GET', routeId: 'MOCK-2' })).toBeUndefined()
  })

  it('http-500 and http-503 map to the contract errors', () => {
    runtime.activate(['http-500'])
    expect(runtime.gateFor(get)).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' })
    expect(runtime.gateFor({ method: 'GET', routeId: 'CAT-4' })).toBeUndefined()
    runtime.activate(['http-503'])
    const gate = runtime.gateFor({ method: 'GET', routeId: 'CAT-4' })
    expect(gate).toBeInstanceOf(MockHttpError)
    expect(gate).toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE', retryAfterMs: 1000 })
  })

  it('flaky-then-ok fails exactly 3 times per activation, then succeeds', () => {
    runtime.activate(['flaky-then-ok'])

    const results = [1, 2, 3, 4, 5].map(() => runtime.gateFor(get) !== undefined)
    expect(results).toEqual([true, true, true, false, false])
    runtime.activate(['flaky-then-ok'])
    expect(runtime.gateFor(get)).toBeDefined()
  })

  it('favorite-fail and wallet-rejected block only their routes, and only in the late (post-auth) phase', () => {
    runtime.activate(['favorite-fail', 'wallet-rejected'])

    expect(runtime.gateFor({ method: 'PUT', routeId: 'FAV-2' })).toBeUndefined()
    expect(runtime.gateFor({ method: 'POST', routeId: 'WC-1' })).toBeUndefined()
    expect(runtime.gateFor({ method: 'PUT', routeId: 'FAV-2' }, 'late')).toMatchObject({
      status: 503,
    })
    expect(runtime.gateFor({ method: 'DELETE', routeId: 'FAV-3' }, 'late')).toMatchObject({
      status: 503,
    })
    expect(runtime.gateFor({ method: 'GET', routeId: 'FAV-1' }, 'late')).toBeUndefined()
    expect(runtime.gateFor({ method: 'POST', routeId: 'WC-1' }, 'late')).toMatchObject({
      status: 409,
      code: 'WALLET_REJECTED',
    })
  })

  it('keeps offline and 5xx in the early phase', () => {
    runtime.activate(['offline', 'http-500'])

    expect(runtime.gateFor(get, 'late')).toBeUndefined()
    expect(runtime.gateFor(get)).toBe('network')
  })
})

describe('one-shots and creation claims', () => {
  it('fires a one-shot once per activation and rearms on re-activation', () => {
    expect(runtime.consumeOneShot('price-changed')).toBe(false)
    runtime.activate(['price-changed'])

    expect(runtime.consumeOneShot('price-changed')).toBe(true)
    expect(runtime.consumeOneShot('price-changed')).toBe(false)
    expect(create().consumeOneShot('price-changed')).toBe(false)
    runtime.rearm()
    expect(runtime.consumeOneShot('price-changed')).toBe(true)
  })

  it('claims the first creation per key only while timeout-after-create is active', () => {
    expect(runtime.claimFirstCreation('k1')).toBe(false)
    runtime.activate(['timeout-after-create'])

    expect(runtime.claimFirstCreation('k1')).toBe(true)
    expect(runtime.claimFirstCreation('k1')).toBe(false)
    expect(runtime.claimFirstCreation('k2')).toBe(true)
  })
})

describe('formValidationErrors', () => {
  it('returns deterministic field errors for the guarded routes only', () => {
    expect(formValidationErrors('PRF-2')?.ensName?.[0]?.code).toBe('ENS_INVALID')
    expect(formValidationErrors('WAL-2')?.address?.[0]?.code).toBe('ADDRESS_INVALID')
    expect(formValidationErrors('WAL-3')?.referralCode?.[0]?.code).toBe('REFERRAL_CODE_INVALID')
    expect(formValidationErrors('PRF-5')?.currentPassword?.[0]?.code).toBe(
      'INVALID_CURRENT_PASSWORD',
    )
    expect(formValidationErrors('CAT-3')).toBeUndefined()
  })
})
