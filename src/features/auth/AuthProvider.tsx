import type { ReactNode } from 'react'
import { SessionContext } from './context'
import type { SessionManager } from './session-manager'

interface AuthProviderProps {
  session: SessionManager
  children: ReactNode
}

/** Entrega o gerenciador de sessão (criado fora do React) à árvore. */
export function AuthProvider({ session, children }: AuthProviderProps) {
  return <SessionContext value={session}>{children}</SessionContext>
}
