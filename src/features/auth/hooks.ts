import { useQuery } from '@tanstack/react-query'
import { use, useSyncExternalStore } from 'react'
import type { User } from '@/contracts'
import { SessionContext } from './context'
import { sessionQueryOptions } from './queries'
import type { SessionManager, SessionState } from './session-manager'

export function useSessionManager(): SessionManager {
  const manager = use(SessionContext)
  if (manager === null) throw new Error('useAuth precisa estar dentro de <AuthProvider>.')
  return manager
}

export interface AuthApiActions {
  login: SessionManager['login']
  register: SessionManager['register']
  logout: SessionManager['logout']
}

/** Estado da sessão (reativo) e as ações de login, cadastro e logout. */
export function useAuth(): SessionState & AuthApiActions {
  const manager = useSessionManager()
  const state = useSyncExternalStore(manager.subscribe, manager.getState)
  return { ...state, login: manager.login, register: manager.register, logout: manager.logout }
}

/** Usuário da sessão (nome e avatar do header); `null` para visitante ou enquanto carrega. */
export function useSessionUser(): User | null {
  const { status } = useAuth()
  const { data } = useQuery({ ...sessionQueryOptions(), enabled: status === 'authenticated' })
  return status === 'authenticated' ? (data?.user ?? null) : null
}
