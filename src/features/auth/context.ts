import { createContext } from 'react'
import type { SessionManager } from './session-manager'

export const SessionContext = createContext<SessionManager | null>(null)
