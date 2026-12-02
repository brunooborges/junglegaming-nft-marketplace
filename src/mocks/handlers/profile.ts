import {
  ChangePasswordRequestSchema,
  ProfileSchema,
  UpdateProfileRequestSchema,
  type FieldErrors,
} from '@/contracts'
import type { MockApp } from '@/mocks/app'
import { createPasswordRecord, verifyPassword } from '@/mocks/auth/password'
import { AVATAR_MAX_BYTES, sniffImageType } from '@/mocks/domain/avatar'
import { profileView } from '@/mocks/domain/users'
import type { MockDbState, UserRecord } from '@/mocks/db/types'
import { formValidationErrors } from '@/mocks/scenarios/registry'
import { fieldError } from '@/mocks/util/field-errors'
import { MockHttpError, httpError } from '@/mocks/util/http-error'
import { parseMultipartFiles } from '@/mocks/util/multipart'
import { parseBody, route, type RouteContext } from './route'
import { must } from '@/mocks/util/must'
import { getOwn } from '@/mocks/util/own'

const AVATAR_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

function userOf(ctx: RouteContext, state: MockDbState): UserRecord {
  const user = ctx.auth.user ? getOwn(state.users, ctx.auth.user.id) : undefined
  if (!user) throw httpError.unauthorized()
  return user
}

function guardScenario(app: MockApp, routeId: string): void {
  const errors: FieldErrors | undefined = app.scenarios.isActive('form-server-validation')
    ? formValidationErrors(routeId)
    : undefined
  if (errors) throw httpError.badRequest('VALIDATION_ERROR', { fieldErrors: errors })
}

function assertUnique(
  state: MockDbState,
  self: UserRecord,
  patch: { email?: string | undefined; username?: string | undefined },
): void {
  const others = Object.values(state.users).filter((user) => user.id !== self.id)
  const emailTaken = patch.email !== undefined && others.some((user) => user.email === patch.email)
  const usernameTaken =
    patch.username !== undefined && others.some((user) => user.username === patch.username)
  if (!emailTaken && !usernameTaken) return
  throw new MockHttpError(409, emailTaken ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN', {
    fieldErrors: {
      ...(emailTaken ? { email: [fieldError('EMAIL_TAKEN')] } : {}),
      ...(usernameTaken ? { username: [fieldError('USERNAME_TAKEN')] } : {}),
    },
  })
}

async function readAvatar(ctx: RouteContext): Promise<Blob> {
  const body = new Uint8Array(await ctx.request.arrayBuffer())
  const file = parseMultipartFiles(body, ctx.request.headers.get('Content-Type')).find(
    (part) => part.field === 'file',
  )
  if (!file) {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { file: [fieldError('REQUIRED')] },
    })
  }
  if (!AVATAR_MIME_TYPES.includes(file.type) || sniffImageType(file.bytes) === null) {
    throw httpError.badRequest('AVATAR_TYPE', {
      fieldErrors: { file: [fieldError('INVALID_FORMAT')] },
    })
  }
  if (file.bytes.length > AVATAR_MAX_BYTES) {
    throw httpError.badRequest('AVATAR_TOO_LARGE', {
      fieldErrors: { file: [fieldError('TOO_LONG')] },
    })
  }
  return new Blob([file.bytes], { type: file.type })
}

/** PRF-1..PRF-5 (contracts §4.8). */
export function profileHandlers(app: MockApp) {
  const { db } = app
  const nowIso = (ctx: RouteContext): string => new Date(ctx.nowMs).toISOString()

  return [
    route(
      app,
      'get',
      '/me/profile',
      'PRF-1',
      (ctx) => ({ body: profileView(userOf(ctx, db.read())) }),
      { auth: 'A', schema: ProfileSchema },
    ),

    route(
      app,
      'patch',
      '/me/profile',
      'PRF-2',
      async (ctx) => {
        const user = userOf(ctx, db.read())
        guardScenario(app, 'PRF-2')
        const body = parseBody(UpdateProfileRequestSchema, await ctx.json())
        assertUnique(db.read(), user, body)
        const updated = db.transaction((draft) => {
          const record = must(getOwn(draft.users, user.id), 'usuário')
          for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
            if (value !== undefined) (record as unknown as Record<string, unknown>)[key] = value
          }
          record.updatedAt = nowIso(ctx)
          return record
        })
        return { body: profileView(updated) }
      },
      { auth: 'A', schema: ProfileSchema },
    ),

    route(
      app,
      'put',
      '/me/profile/avatar',
      'PRF-3',
      async (ctx) => {
        const user = userOf(ctx, db.read())
        const file = await readAvatar(ctx)
        const dataUrl = await app.options.avatarEncoder(file)
        const updated = db.transaction((draft) => {
          const record = must(getOwn(draft.users, user.id), 'usuário')
          record.avatarUrl = dataUrl
          record.updatedAt = nowIso(ctx)
          return record
        })
        return { body: profileView(updated) }
      },
      { auth: 'A', schema: ProfileSchema },
    ),

    route(
      app,
      'delete',
      '/me/profile/avatar',
      'PRF-4',
      (ctx) => {
        const user = userOf(ctx, db.read())
        if (user.avatarUrl === null) return { body: profileView(user) }
        const updated = db.transaction((draft) => {
          const record = must(getOwn(draft.users, user.id), 'usuário')
          record.avatarUrl = null
          record.updatedAt = nowIso(ctx)
          return record
        })
        return { body: profileView(updated) }
      },
      { auth: 'A', schema: ProfileSchema },
    ),

    route(
      app,
      'post',
      '/me/password',
      'PRF-5',
      async (ctx) => {
        const user = userOf(ctx, db.read())
        guardScenario(app, 'PRF-5')
        const body = parseBody(ChangePasswordRequestSchema, await ctx.json())
        if (!(await verifyPassword(body.currentPassword, user.password))) {
          throw httpError.badRequest('VALIDATION_ERROR', {
            fieldErrors: { currentPassword: [fieldError('INVALID_CURRENT_PASSWORD')] },
          })
        }
        if (body.newPassword === body.currentPassword) {
          throw httpError.badRequest('VALIDATION_ERROR', {
            fieldErrors: { newPassword: [fieldError('SAME_AS_CURRENT')] },
          })
        }
        const password = await createPasswordRecord(body.newPassword)
        const currentToken = ctx.auth.user?.token
        db.transaction((draft) => {
          const record = must(getOwn(draft.users, user.id), 'usuário')
          record.password = password
          record.updatedAt = nowIso(ctx)
          for (const session of Object.values(draft.sessions)) {
            if (session.userId === user.id && session.token !== currentToken) {
              Reflect.deleteProperty(draft.sessions, session.token)
            }
          }
        })
        return { status: 204 }
      },
      { auth: 'A' },
    ),
  ]
}
