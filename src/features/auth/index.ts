export { AuthProvider } from './AuthProvider'
export { AuthSurface } from './components/AuthSurface'
export type { AuthMode } from './components/auth-view'
export { requireAuth, requireGuest } from './guards'
export { useAuth, useSessionManager, useSessionUser } from './hooks'
export { authSearchSchema, closeTarget, type AuthSearch } from './search'
export {
  createSessionManager,
  type AuthOutcome,
  type SessionManager,
  type SessionState,
  type SessionStatus,
} from './session-manager'
export { authApi } from './api'
export { checkoutDraftKey, createSessionStorage, INTENT_KEY } from './session-storage'
