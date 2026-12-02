import {
  DEFAULT_LATENCY_MS,
  FLAKY_FAILURES,
  STORAGE_KEYS,
  VARIABLE_LATENCY_MAX_MS,
  VARIABLE_LATENCY_MIN_MS,
  VARIABLE_LATENCY_SEED,
} from '@/mocks/config'
import type { MockDb } from '@/mocks/db/store'
import type { KeyValueStorage } from '@/mocks/db/persistence'
import { intBetween, mulberry32 } from '@/mocks/util/prng'
import type { MockHttpError } from '@/mocks/util/http-error'
import { ScenarioIdSchema, type ScenarioId } from './ids'
import { scenarioDef, type RouteInfo, type ScenarioCounters } from './registry'

/** Estado de cenários persistido em `localStorage['kurio-mock:scenarios']`. */
export interface ScenarioState {
  /** Em ordem de ativação (em conflito de latência, vale o último). */
  active: ScenarioId[]
  /** One-shots já disparados desde a ativação. */
  fired: ScenarioId[]
  counters: { outOfOrder: number; flaky: number; latencyRngState: number | null }
  /** Chaves de idempotência já criadas sob `timeout-after-create`. */
  keysCreated: string[]
}

const EMPTY_COUNTERS = { outOfOrder: 0, flaky: 0, latencyRngState: null } as const

export function emptyScenarioState(active: ScenarioId[] = []): ScenarioState {
  return { active, fired: [], counters: { ...EMPTY_COUNTERS }, keysCreated: [] }
}

/** Remove `default` e duplicatas, preservando a ordem. */
export function normalizeScenarios(ids: readonly ScenarioId[]): ScenarioId[] {
  return [...new Set(ids)].filter((id) => id !== 'default')
}

function loadScenarioState(storage: KeyValueStorage): ScenarioState {
  try {
    const raw = storage.getItem(STORAGE_KEYS.scenarios)
    if (raw === null) return emptyScenarioState()
    const parsed = JSON.parse(raw) as Partial<ScenarioState>
    const active = ScenarioIdSchema.array().safeParse(parsed.active)
    if (!active.success) return emptyScenarioState()
    return {
      active: normalizeScenarios(active.data),
      fired: ScenarioIdSchema.array().catch([]).parse(parsed.fired),
      counters: { ...EMPTY_COUNTERS, ...parsed.counters },
      keysCreated: Array.isArray(parsed.keysCreated) ? parsed.keysCreated.map(String) : [],
    }
  } catch {
    return emptyScenarioState()
  }
}

export type GatePhase = 'early' | 'late'

export interface ScenarioRuntime {
  active: () => ScenarioId[]
  isActive: (id: ScenarioId) => boolean
  /** Substitui os ativos, zera one-shots e contadores e executa as ações de ativação. */
  activate: (ids: readonly ScenarioId[]) => void
  /** Rearma sem mudar a lista (MOCK-1 sem `scenarios`, S5-c). */
  rearm: () => void
  /** `true` na primeira chamada de um one-shot ativo; depois `false` até a próxima ativação. */
  consumeOneShot: (id: ScenarioId) => boolean
  /** Latência da requisição: 200 ms, sobrescrita pelo último cenário ativo que opina. */
  latencyFor: (info: RouteInfo) => number
  /** Primeiro cenário ativo que bloqueia a requisição. */
  gateFor: (info: RouteInfo, phase?: GatePhase) => MockHttpError | 'network' | undefined
  /** `timeout-after-create`: `true` se é a primeira criação sob essa chave desde a ativação. */
  claimFirstCreation: (key: string) => boolean
  snapshot: () => ScenarioState
}

export function createScenarioRuntime(storage: KeyValueStorage, db: MockDb): ScenarioRuntime {
  let state = loadScenarioState(storage)

  const persist = (): void => {
    try {
      storage.setItem(STORAGE_KEYS.scenarios, JSON.stringify(state))
    } catch {
      /* cota cheia: os cenários seguem em memória */
    }
  }

  const counters: ScenarioCounters = {
    nextOutOfOrderArrival() {
      state = {
        ...state,
        counters: { ...state.counters, outOfOrder: state.counters.outOfOrder + 1 },
      }
      persist()
      return state.counters.outOfOrder
    },
    takeFlakyFailure() {
      if (state.counters.flaky >= FLAKY_FAILURES) return false
      state = { ...state, counters: { ...state.counters, flaky: state.counters.flaky + 1 } }
      persist()
      return true
    },
    nextVariableLatency() {
      const rng = mulberry32(VARIABLE_LATENCY_SEED, state.counters.latencyRngState ?? undefined)
      const value = intBetween(rng, VARIABLE_LATENCY_MIN_MS, VARIABLE_LATENCY_MAX_MS)
      state = { ...state, counters: { ...state.counters, latencyRngState: rng.getState() } }
      persist()
      return value
    },
  }

  const activate = (ids: readonly ScenarioId[]): void => {
    state = emptyScenarioState(normalizeScenarios(ids))
    persist()
    const hooks = state.active.map(scenarioDef).filter((def) => def.onActivate !== undefined)
    if (hooks.length === 0) return
    db.transaction((draft) => {
      for (const def of hooks) def.onActivate?.(draft, Date.now())
    })
  }

  return {
    active: () => [...state.active],
    isActive: (id) => state.active.includes(id),
    activate,
    rearm: () => {
      activate(state.active)
    },
    consumeOneShot(id) {
      if (!state.active.includes(id) || state.fired.includes(id)) return false
      state = { ...state, fired: [...state.fired, id] }
      persist()
      return true
    },
    latencyFor(info) {
      let latency = DEFAULT_LATENCY_MS
      for (const id of state.active) {
        latency = scenarioDef(id).latency?.(info, counters) ?? latency
      }
      return latency
    },
    gateFor(info, phase = 'early') {
      for (const id of state.active) {
        const def = scenarioDef(id)
        if ((def.gatePhase ?? 'early') !== phase) continue
        const gate = def.gate?.(info, counters)
        if (gate !== undefined) return gate
      }
      return undefined
    },
    claimFirstCreation(key) {
      if (!state.active.includes('timeout-after-create') || state.keysCreated.includes(key)) {
        return false
      }
      state = { ...state, keysCreated: [...state.keysCreated, key] }
      persist()
      return true
    },
    snapshot: () => state,
  }
}
