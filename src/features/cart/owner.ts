import { useSessionManager, type SessionState } from '@/features/auth'
import { qk, type QueryOwner } from '@/lib/query-keys'

export function ownerOf(state: Pick<SessionState, 'identity' | 'guestId'>): QueryOwner {
  return state.identity === null
    ? qk.owner.guest(state.guestId)
    : qk.owner.user(state.identity.userId)
}

export function isSameOwner(a: QueryOwner, b: QueryOwner): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

export function useCurrentOwner(): () => QueryOwner {
  const session = useSessionManager()
  return () => ownerOf(session.getState())
}
