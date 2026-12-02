import { AuthResponseSchema, LoginRequestSchema, RegisterRequestSchema } from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { createPasswordRecord, verifyPassword } from '@/mocks/auth/password'
import { authResponse, createSession, findUserByEmail } from '@/mocks/domain/users'
import { fieldError } from '@/mocks/util/field-errors'
import { MockHttpError, httpError } from '@/mocks/util/http-error'
import { nextId } from '@/mocks/util/sequence-ids'
import { parseBody, route } from './route'
import { getOwn } from '@/mocks/util/own'

/** AUTH-1..AUTH-4 (contracts §4.1). */
export function authHandlers(app: MockApp) {
  const { db } = app

  return [
    route(
      app,
      'post',
      '/auth/register',
      'AUTH-1',
      async (ctx) => {
        const body = parseBody(RegisterRequestSchema, await ctx.json())
        const users = Object.values(db.read().users)
        const emailTaken = users.some((user) => user.email === body.email)
        const usernameTaken = users.some((user) => user.username === body.username)
        if (emailTaken || usernameTaken) {
          throw new MockHttpError(409, emailTaken ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN', {
            fieldErrors: {
              ...(emailTaken ? { email: [fieldError('EMAIL_TAKEN')] } : {}),
              ...(usernameTaken ? { username: [fieldError('USERNAME_TAKEN')] } : {}),
            },
          })
        }
        const password = await createPasswordRecord(body.password)
        const response = db.transaction((draft) => {
          const id = nextId(draft, 'usr')
          const user = {
            id,
            email: body.email,
            username: body.username,
            displayName: body.username,
            ensName: '',
            walletNickname: '',
            avatarUrl: null,
            password,
            updatedAt: new Date(ctx.nowMs).toISOString(),
          }
          draft.users[id] = user
          return authResponse(user, createSession(draft, id, ctx.nowMs))
        })
        return { status: 201, body: response }
      },
      { schema: AuthResponseSchema },
    ),

    route(
      app,
      'post',
      '/auth/login',
      'AUTH-2',
      async (ctx) => {
        const body = parseBody(LoginRequestSchema, await ctx.json())
        const user = findUserByEmail(db.read(), body.email)
        const valid = user !== undefined && (await verifyPassword(body.password, user.password))
        if (!user || !valid) throw httpError.unauthorized('INVALID_CREDENTIALS')
        const session = db.transaction((draft) => createSession(draft, user.id, ctx.nowMs))
        return { body: authResponse(user, session) }
      },
      { schema: AuthResponseSchema },
    ),

    route(
      app,
      'get',
      '/auth/session',
      'AUTH-3',
      (ctx) => {
        const state = db.read()
        const token = ctx.auth.user?.token ?? ''
        const session = getOwn(state.sessions, token)
        const user = ctx.auth.user ? getOwn(state.users, ctx.auth.user.id) : undefined
        if (!session || !user) throw httpError.unauthorized()
        return { body: authResponse(user, session) }
      },
      { auth: 'A', schema: AuthResponseSchema },
    ),

    route(
      app,
      'post',
      '/auth/logout',
      'AUTH-4',
      (ctx) => {
        const token = ctx.auth.user?.token
        if (token !== undefined) {
          db.transaction((draft) => {
            Reflect.deleteProperty(draft.sessions, token)
          })
        }
        return { status: 204 }
      },
      { auth: 'optional-A' },
    ),
  ]
}
