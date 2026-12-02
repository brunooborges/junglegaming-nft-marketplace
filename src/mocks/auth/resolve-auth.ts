import type { MockDbState } from '@/mocks/db/types'
import { MockHttpError, httpError } from '@/mocks/util/http-error'
import { fieldError } from '@/mocks/util/field-errors'
import { getOwn } from '@/mocks/util/own'

/**
 * Autenticação do mock (docs/contracts.md §1, legenda):
 * - `A`: Bearer obrigatório (sem token ou desconhecido → UNAUTHENTICATED; expirado → SESSION_EXPIRED).
 * - `G`: Bearer **ou** `X-Guest-Id`. Bearer presente e inválido → 401, sem fallback para visitante
 *   (S5-b: `X-Guest-Id` malformado → 400; sem nenhum dos dois → 401).
 * - `optional-A`: token válido identifica o usuário; qualquer outro caso segue anônimo.
 */

export type AuthMode = 'none' | 'A' | 'G' | 'optional-A'

export interface AuthContext {
  user: { id: string; token: string } | null
  guestId: string | null
  /** Dono do carrinho: `user:<id>` ou `guest:<id>`; `null` em rotas sem dono. */
  owner: { type: 'user' | 'guest'; id: string; key: string } | null
}

const ANONYMOUS: AuthContext = { user: null, guestId: null, owner: null }
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const BEARER = /^Bearer\s+(\S+)$/i

function bearerOf(headers: Headers): string | null | undefined {
  const raw = headers.get('Authorization')
  if (raw === null) return undefined
  return BEARER.exec(raw)?.[1] ?? null
}

/** Usuário da sessão, ou o erro 401 correspondente. */
export function validateToken(
  state: MockDbState,
  token: string | null,
  nowMs: number,
): { id: string; token: string } | MockHttpError {
  const session = token === null ? undefined : getOwn(state.sessions, token)
  if (token === null || !session || !getOwn(state.users, session.userId))
    return httpError.unauthorized()
  if (nowMs >= Date.parse(session.expiresAt)) return httpError.unauthorized('SESSION_EXPIRED')
  return { id: session.userId, token }
}

function userContext(user: { id: string; token: string }): AuthContext {
  return { user, guestId: null, owner: { type: 'user', id: user.id, key: `user:${user.id}` } }
}

function guestOf(headers: Headers): AuthContext {
  const guestId = headers.get('X-Guest-Id')
  if (guestId === null) throw httpError.unauthorized()
  if (!UUID_V4.test(guestId)) {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { 'X-Guest-Id': [fieldError('INVALID_FORMAT')] },
    })
  }
  return { user: null, guestId, owner: { type: 'guest', id: guestId, key: `guest:${guestId}` } }
}

export function resolveAuth(
  state: MockDbState,
  headers: Headers,
  mode: AuthMode,
  nowMs: number,
): AuthContext {
  if (mode === 'none') return ANONYMOUS
  const token = bearerOf(headers)

  if (mode === 'optional-A') {
    if (token === undefined || token === null) return ANONYMOUS
    const result = validateToken(state, token, nowMs)
    return result instanceof MockHttpError ? ANONYMOUS : userContext(result)
  }

  if (mode === 'G' && token === undefined) return guestOf(headers)

  const result = validateToken(state, token ?? null, nowMs)
  if (result instanceof MockHttpError) throw result
  const context = userContext(result)
  return { ...context, guestId: headers.get('X-Guest-Id') }
}
