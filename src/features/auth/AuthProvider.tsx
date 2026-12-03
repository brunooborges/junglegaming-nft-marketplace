import type { ReactNode } from 'react'
import { SessionContext } from './context'
import type { SessionManager } from './session-manager'

interface AuthProviderProps {
  session: SessionManager
  children: ReactNode
}

export function AuthProvider({ session, children }: AuthProviderProps) {
  return <SessionContext value={session}>{children}</SessionContext>
}
