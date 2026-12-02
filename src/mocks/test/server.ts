import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { setAuthProvider } from '@/lib/http/client'
import { createMockApp, type MockApp } from '@/mocks/app'
import { createMemoryStorage } from '@/mocks/db/persistence'
import type { AvatarEncoder } from '@/mocks/domain/avatar'
import { createSession } from '@/mocks/domain/users'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'

/**
 * Infraestrutura de testes: o mock completo atrás do `msw/node`, exercitado pelo cliente HTTP real
 * (`@/lib/http/client`). Só testes importam este arquivo (excluído da cobertura).
 */

export const GUEST_ID = '5b0d2a54-7d49-4c0b-8e5f-1c6f3b9e8a10'
export const OTHER_GUEST_ID = '0f6c1f2e-3a7b-4d8e-9a1b-2c3d4e5f6a7b'

export const stubAvatarEncoder: AvatarEncoder = (file) =>
  Promise.resolve(`data:image/webp;base64,STUB${String(file.size)}`)

export interface TestIdentity {
  /** Cria uma sessão direta no DB (sem PBKDF2) e passa a enviá-la como Bearer. */
  loginAs: (user: 'a' | 'b') => string
  /** Passa a enviar um token já emitido (por exemplo, o de um cadastro feito por HTTP). */
  useSession: (sessionToken: string) => void
  asGuest: (guestId?: string) => string
  anonymous: () => void
  token: () => string | null
}

export interface MockTestKit {
  app: MockApp
  identity: TestIdentity
  /** O servidor MSW: `server.use(...)` troca um handler só até o fim do teste (ex.: respostas fora de ordem). */
  server: ReturnType<typeof setupServer>
}

export interface MockTestOptions {
  latency?: 'real' | 'none'
}

/** Registra os hooks do Vitest; chame no topo do arquivo de teste. */
export function setupMockServer(options: MockTestOptions = {}): MockTestKit {
  const app = createMockApp({
    storage: createMemoryStorage(),
    latency: options.latency ?? 'none',
    avatarEncoder: stubAvatarEncoder,
    validateResponses: true,
  })
  const server = setupServer(...app.handlers)
  let token: string | null = null
  let guestId: string | null = null

  const identity: TestIdentity = {
    loginAs(user) {
      const session = app.db.transaction((draft) =>
        createSession(draft, PUBLIC_FIXTURES.users[user].id, Date.now()),
      )
      token = session.token
      guestId = null
      return session.token
    },
    useSession(sessionToken) {
      token = sessionToken
      guestId = null
    },
    asGuest(id = GUEST_ID) {
      token = null
      guestId = id
      return id
    },
    anonymous() {
      token = null
      guestId = null
    },
    token: () => token,
  }

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' })
  })
  beforeEach(() => {
    app.control.reset([])
    identity.anonymous()
    setAuthProvider({ getToken: () => token, getGuestId: () => guestId })
  })
  afterEach(() => {
    server.resetHandlers()
    app.dispose()
  })
  afterAll(() => {
    server.close()
  })

  return { app, identity, server }
}
