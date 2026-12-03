import { useSessionManager, type SessionState } from '@/features/auth'
import { qk, type QueryOwner } from '@/lib/query-keys'

/** Dono do carrinho (ARCHITECTURE.md §9): o usuário da sessão ou, sem sessão, o visitante. */
export function ownerOf(state: Pick<SessionState, 'identity' | 'guestId'>): QueryOwner {
  return state.identity === null
    ? qk.owner.guest(state.guestId)
    : qk.owner.user(state.identity.userId)
}

export function isSameOwner(a: QueryOwner, b: QueryOwner): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

/**
 * Lê o dono ATUAL no momento da chamada, não o do render: as continuações assíncronas de uma
 * mutation comparam com ele antes de escrever no cache: depois de logout ou troca de usuário a resposta tardia não grava.
 */
export function useCurrentOwner(): () => QueryOwner {
  const session = useSessionManager()
  return () => ownerOf(session.getState())
}
