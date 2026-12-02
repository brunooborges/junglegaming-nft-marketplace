import type { RequestHandler } from 'msw'
import { createControl, type MockControl } from '@/mocks/control/service'
import { createMemoryStorage, type KeyValueStorage } from '@/mocks/db/persistence'
import { createLock, type AsyncLock } from '@/mocks/db/lock'
import { createDb, type MockDb } from '@/mocks/db/store'
import type { AvatarEncoder } from '@/mocks/domain/avatar'
import { createUpkeep, type Upkeep } from '@/mocks/domain/upkeep'
import { createHandlers } from '@/mocks/handlers'
import { createScenarioRuntime, type ScenarioRuntime } from '@/mocks/scenarios/runtime'

export interface MockAppOptions {
  storage?: KeyValueStorage
  /** `none` pula toda espera (testes); `real` aplica a latência dos cenários. */
  latency?: 'real' | 'none'
  /** Redimensiona o avatar (PRF-3). O navegador usa canvas; os testes, um stub. */
  avatarEncoder?: AvatarEncoder
  /** Valida os corpos 2xx com os schemas do contrato (DEV/teste). */
  validateResponses?: boolean
}

export interface ResolvedMockOptions {
  latency: 'real' | 'none'
  avatarEncoder: AvatarEncoder
  validateResponses: boolean
}

export interface MockApp {
  db: MockDb
  lock: AsyncLock
  scenarios: ScenarioRuntime
  options: ResolvedMockOptions
  control: MockControl
  /** Manutenção preguiçosa: liquida pedidos vencidos e derruba conexões. Chamar dentro do lock. */
  upkeep: () => void
  /** Agenda uma manutenção no instante `atMs` (liquidação de pedido, queda de conexão). */
  schedule: (atMs: number) => void
  /** Agenda os timers de pedidos e conexões pendentes (boot). */
  scheduleAll: () => void
  /** Cancela timers pendentes (testes). */
  dispose: () => void
  handlers: RequestHandler[]
}

const unsupportedEncoder: AvatarEncoder = () => Promise.reject(new Error('avatarEncoder ausente'))

/** Servidor mock completo: DB persistido, cenários, controle e handlers MSW. */
export function createMockApp(options: MockAppOptions = {}): MockApp {
  const storage = options.storage ?? createMemoryStorage()
  const db = createDb({ storage })
  const app = {
    db,
    lock: createLock(),
    scenarios: createScenarioRuntime(storage, db),
    options: {
      latency: options.latency ?? 'real',
      avatarEncoder: options.avatarEncoder ?? unsupportedEncoder,
      validateResponses: options.validateResponses ?? import.meta.env.DEV,
    },
  } as MockApp

  const upkeep: Upkeep = createUpkeep(app)
  app.upkeep = upkeep.run
  app.schedule = upkeep.schedule
  app.scheduleAll = upkeep.scheduleAll
  app.dispose = upkeep.dispose
  app.control = createControl(app, upkeep)
  app.handlers = createHandlers(app)
  return app
}
