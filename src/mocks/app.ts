import type { RequestHandler, WebSocketHandler } from 'msw'
import { createControl, type MockControl } from '@/mocks/control/service'
import { createMemoryStorage, type KeyValueStorage } from '@/mocks/db/persistence'
import { createLock, type AsyncLock } from '@/mocks/db/lock'
import { createDb, type MockDb } from '@/mocks/db/store'
import type { AvatarEncoder } from '@/mocks/domain/avatar'
import { createUpkeep, type Upkeep } from '@/mocks/domain/upkeep'
import { createHandlers } from '@/mocks/handlers'
import { createScenarioRuntime, type ScenarioRuntime } from '@/mocks/scenarios/runtime'
import { createSocketServer, type SocketServer } from '@/mocks/socket/server'

export interface MockAppOptions {
  storage?: KeyValueStorage

  latency?: 'real' | 'none'

  avatarEncoder?: AvatarEncoder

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

  socket: SocketServer

  upkeep: () => void

  schedule: (atMs: number) => void

  scheduleAll: () => void

  dispose: () => void

  handlers: (RequestHandler | WebSocketHandler)[]
}

const unsupportedEncoder: AvatarEncoder = () => Promise.reject(new Error('avatarEncoder ausente'))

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

  app.socket = createSocketServer(app)
  app.dispose = () => {
    upkeep.dispose()
    app.socket.dispose()
  }
  app.control = createControl(app, upkeep)
  app.handlers = [...createHandlers(app), app.socket.handler]
  return app
}
