import type { AuthResponse, Profile, Session, User } from '@/contracts'
import { uuid } from '@/lib/ids'
import { SESSION_TTL_MS } from '@/mocks/config'
import type { MockDbState, UserRecord } from '@/mocks/db/types'

export function userView(user: UserRecord): User {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    username: user.username,
    avatarUrl: user.avatarUrl,
  }
}

export function profileView(user: UserRecord): Profile {
  return {
    userId: user.id,
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    ensName: user.ensName,
    walletNickname: user.walletNickname,
    avatarUrl: user.avatarUrl,
    updatedAt: user.updatedAt,
  }
}

/** Nova sessão com TTL de 60 min, não deslizante. O token é aleatório (não faz parte da seed). */
export function createSession(draft: MockDbState, userId: string, nowMs: number): Session {
  const session: Session = {
    token: uuid(),
    userId,
    issuedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + SESSION_TTL_MS).toISOString(),
  }
  draft.sessions[session.token] = session
  return session
}

export function authResponse(user: UserRecord, session: Session): AuthResponse {
  return { user: userView(user), session }
}

export function findUserByEmail(state: MockDbState, email: string): UserRecord | undefined {
  return Object.values(state.users).find((user) => user.email === email)
}
