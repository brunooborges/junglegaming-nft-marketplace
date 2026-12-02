import { describe, expect, it } from 'vitest'
import { AuthResponseSchema, ProfileSchema } from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()
const ana = PUBLIC_FIXTURES.users.a

const getProfile = () => request(ProfileSchema, { url: '/me/profile' })
const patchProfile = (data: object) =>
  request(ProfileSchema, { method: 'PATCH', url: '/me/profile', data })
const changePassword = (data: object) =>
  requestNoContent({ method: 'POST', url: '/me/password', data })

const BOUNDARY = '----kurio-test-boundary'

/** multipart/form-data montado à mão (bytes exatos, com CRLF). */
function avatarForm(
  bytes: number[],
  type: string,
  size = bytes.length,
  field = 'file',
): Uint8Array<ArrayBuffer> {
  const head = new TextEncoder().encode(
    `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${field}"; filename="avatar"\r\nContent-Type: ${type}\r\n\r\n`,
  )
  const tail = new TextEncoder().encode(`\r\n--${BOUNDARY}--\r\n`)
  const body = new Uint8Array(new ArrayBuffer(head.length + size + tail.length))
  body.set(head)
  body.set(bytes, head.length)
  body.set(tail, head.length + size)
  return body
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

interface UploadResult {
  status: number
  body: { error?: { code: string; fieldErrors?: Record<string, { code: string }[]> } } & Record<
    string,
    unknown
  >
}

/** Envia por `fetch` do Node: o XHR do jsdom não entrega multipart ao msw/node. */
async function upload(body: Uint8Array<ArrayBuffer>): Promise<UploadResult> {
  const response = await fetch('http://localhost:3000/api/me/profile/avatar', {
    method: 'PUT',
    body,
    headers: {
      'Content-Type': `multipart/form-data; boundary=${BOUNDARY}`,
      Authorization: `Bearer ${identity.token() ?? ''}`,
    },
  })
  return { status: response.status, body: (await response.json()) as UploadResult['body'] }
}

describe('profile (PRF-1, PRF-2)', () => {
  it('requires authentication', async () => {
    await expect(getProfile()).rejects.toMatchObject({ status: 401 })
  })

  it('returns the profile of the signed-in user', async () => {
    identity.loginAs('a')

    expect(await getProfile()).toMatchObject({
      userId: 'usr_a',
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      email: ana.email,
      ensName: 'ana.eth',
      avatarUrl: null,
    })
  })

  it('updates only the sent fields and refreshes updatedAt', async () => {
    identity.loginAs('a')
    const before = await getProfile()

    const after = await patchProfile({ displayName: 'Ana R. Ribeiro', ensName: 'anar.eth' })

    expect(after).toMatchObject({
      displayName: 'Ana R. Ribeiro',
      ensName: 'anar.eth',
      username: 'anaribeiro',
    })
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt))
  })

  it('validates fields and requires at least one', async () => {
    identity.loginAs('a')

    await expect(patchProfile({})).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' })
    await expect(patchProfile({ ensName: 'ana.com', displayName: 'x' })).rejects.toMatchObject({
      fieldErrors: { ensName: [{ code: 'ENS_INVALID' }], displayName: [{ code: 'TOO_SHORT' }] },
    })
  })

  it('answers 409 EMAIL_TAKEN and USERNAME_TAKEN with fieldErrors, but lets users keep their own', async () => {
    identity.loginAs('a')

    await expect(patchProfile({ email: PUBLIC_FIXTURES.users.b.email })).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_TAKEN',
      fieldErrors: { email: [{ code: 'EMAIL_TAKEN' }] },
    })
    await expect(patchProfile({ username: 'beatrizlima' })).rejects.toMatchObject({
      code: 'USERNAME_TAKEN',
    })
    expect((await patchProfile({ email: ana.email, username: 'anaribeiro' })).email).toBe(ana.email)
  })

  it('form-server-validation forces ENS_INVALID on a valid PATCH', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['form-server-validation'])

    await expect(patchProfile({ displayName: 'Valido' })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { ensName: [{ code: 'ENS_INVALID' }] },
    })
  })
})

describe('avatar (PRF-3, PRF-4)', () => {
  it('stores the encoded avatar as a data URL and removes it idempotently', async () => {
    identity.loginAs('a')

    const { status, body } = await upload(avatarForm(PNG, 'image/png'))

    expect(status).toBe(200)
    const profile = ProfileSchema.parse(body)
    expect(profile.avatarUrl).toMatch(/^data:image\/webp;base64,/)
    const session = await request(AuthResponseSchema, { url: '/auth/session' })
    expect(session.user.avatarUrl).toBe(profile.avatarUrl)

    const removed = await request(ProfileSchema, { method: 'DELETE', url: '/me/profile/avatar' })
    const again = await request(ProfileSchema, { method: 'DELETE', url: '/me/profile/avatar' })
    expect(removed.avatarUrl).toBeNull()
    expect(again.updatedAt).toBe(removed.updatedAt)
  })

  it('answers AVATAR_TYPE for a wrong MIME type or for bytes that are not an image', async () => {
    identity.loginAs('a')

    const wrongMime = await upload(avatarForm(PNG, 'image/gif'))
    const fakeImage = await upload(avatarForm([0x68, 0x65, 0x6c, 0x6c, 0x6f], 'image/png'))

    expect([wrongMime.status, wrongMime.body.error?.code]).toEqual([400, 'AVATAR_TYPE'])
    expect([fakeImage.status, fakeImage.body.error?.code]).toEqual([400, 'AVATAR_TYPE'])
  })

  it('answers AVATAR_TOO_LARGE above 2 MB', async () => {
    identity.loginAs('a')

    const { status, body } = await upload(avatarForm(PNG, 'image/png', 2 * 1024 * 1024 + 1))

    expect([status, body.error?.code]).toEqual([400, 'AVATAR_TOO_LARGE'])
  })

  it('requires the file field and authentication', async () => {
    identity.loginAs('a')
    const missing = await upload(avatarForm(PNG, 'image/png', PNG.length, 'outro'))
    identity.anonymous()
    const anonymous = await upload(avatarForm(PNG, 'image/png'))

    expect([
      missing.status,
      missing.body.error?.code,
      missing.body.error?.fieldErrors?.file?.[0]?.code,
    ]).toEqual([400, 'VALIDATION_ERROR', 'REQUIRED'])
    expect(anonymous.status).toBe(401)
  })
})

describe('POST /me/password (PRF-5)', () => {
  it('answers 400 with fieldErrors.currentPassword (not 401) for a wrong current password', async () => {
    identity.loginAs('a')

    await expect(
      changePassword({ currentPassword: 'errada123', newPassword: 'Nova@Senha1' }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: { currentPassword: [{ code: 'INVALID_CURRENT_PASSWORD' }] },
    })
  })

  it('rejects a weak new password and one equal to the current', async () => {
    identity.loginAs('a')

    await expect(
      changePassword({ currentPassword: ana.password, newPassword: 'fraca' }),
    ).rejects.toMatchObject({
      fieldErrors: { newPassword: [{ code: 'WEAK_PASSWORD' }] },
    })
    await expect(
      changePassword({ currentPassword: ana.password, newPassword: ana.password }),
    ).rejects.toMatchObject({
      fieldErrors: { newPassword: [{ code: 'SAME_AS_CURRENT' }] },
    })
  })

  it('changes the password, keeps the current session and revokes the others', async () => {
    const current = identity.loginAs('a')
    identity.loginAs('a')
    const second = identity.token() ?? ''
    identity.useSession(current)

    await changePassword({ currentPassword: ana.password, newPassword: 'Nova@Senha1' })

    expect(app.db.read().sessions[current]).toBeDefined()
    expect(app.db.read().sessions[second]).toBeUndefined()
    identity.anonymous()
    const login = await request(AuthResponseSchema, {
      method: 'POST',
      url: '/auth/login',
      data: { email: ana.email, password: 'Nova@Senha1' },
    })
    expect(login.user.id).toBe('usr_a')
    await expect(
      request(AuthResponseSchema, {
        method: 'POST',
        url: '/auth/login',
        data: { email: ana.email, password: ana.password },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
  })

  it('form-server-validation forces INVALID_CURRENT_PASSWORD', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['form-server-validation'])

    await expect(
      changePassword({ currentPassword: ana.password, newPassword: 'Nova@Senha1' }),
    ).rejects.toMatchObject({
      fieldErrors: { currentPassword: [{ code: 'INVALID_CURRENT_PASSWORD' }] },
    })
  })
})
