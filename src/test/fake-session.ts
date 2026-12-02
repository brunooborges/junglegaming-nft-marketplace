import { vi } from 'vitest'
import type { AuthOutcome, SessionManager, SessionState } from '@/features/auth'

/**
 * Gerenciador de sessão falso para testes de componente: estado controlável e ações `vi.fn`.
 * O gerenciador real é coberto em `session-manager.test.ts`.
 */

export const OUTCOME: AuthOutcome = {
  user: {
    id: 'usr_a',
    email: 'ana@kurio.test',
    displayName: 'Ana Ribeiro',
    username: 'anaribeiro',
    avatarUrl: null,
  },
  mergeAdjustments: [],
  mergeFailed: false,
  sameUserAsExpired: false,
}

export type FakeSession = SessionManager & {
  setState: (next: Partial<SessionState>) => void
  login: ReturnType<typeof vi.fn<SessionManager['login']>>
  register: ReturnType<typeof vi.fn<SessionManager['register']>>
  logout: ReturnType<typeof vi.fn<SessionManager['logout']>>
}

export function createFakeSession(initial: Partial<SessionState> = {}): FakeSession {
  let state: SessionState = {
    status: 'guest',
    identity: null,
    endReason: null,
    guestId: 'guest-1',
    ...initial,
  }
  const listeners = new Set<() => void>()
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    setState(next) {
      state = { ...state, ...next }
      for (const listener of [...listeners]) listener()
    },
    start: () => Promise.resolve(),
    ready: () => Promise.resolve(),
    login: vi.fn<SessionManager['login']>(() => Promise.resolve(OUTCOME)),
    register: vi.fn<SessionManager['register']>(() => Promise.resolve(OUTCOME)),
    logout: vi.fn<SessionManager['logout']>(() => Promise.resolve()),
    revalidate: () => Promise.resolve(),
    handleExpired: vi.fn(),
    onExpired: () => () => undefined,
    getGuestId: () => state.guestId,
    dispose: vi.fn(),
  }
}
