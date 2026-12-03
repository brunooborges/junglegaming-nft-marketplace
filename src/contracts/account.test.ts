import { describe, expect, it } from 'vitest'
import {
  AuthResponseSchema,
  ChangePasswordRequestSchema,
  FavoritesSchema,
  LoginRequestSchema,
  ProfileSchema,
  RegisterRequestSchema,
  UpdateProfileRequestSchema,
} from './index'

const user = {
  id: 'usr_a',
  email: 'ana@kurio.test',
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  avatarUrl: null,
}
const session = {
  token: 'tok_abc',
  userId: 'usr_a',
  issuedAt: '2026-06-01T12:00:00.000Z',
  expiresAt: '2026-06-01T13:00:00.000Z',
}
const profile = {
  userId: 'usr_a',
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  walletNickname: 'Principal',
  avatarUrl: 'data:image/webp;base64,AAAA',
  updatedAt: '2026-06-01T12:00:00.000Z',
}

describe('AuthResponseSchema', () => {
  it('accepts a valid user and session', () => {
    expect(AuthResponseSchema.safeParse({ user, session }).success).toBe(true)
  })

  it.each([
    ['missing token', { user, session: { ...session, token: undefined } }],
    ['bad expiresAt', { user, session: { ...session, expiresAt: 'soon' } }],
    ['missing user', { session }],
    ['avatarUrl undefined', { user: { ...user, avatarUrl: undefined }, session }],
  ])('rejects %s', (_label, body) => {
    expect(AuthResponseSchema.safeParse(body).success).toBe(false)
  })
})

describe('auth requests', () => {
  const register = { username: 'ana.r', email: 'Ana@Kurio.test', password: 'Ana@Kurio2026' }

  it('accepts a register request and normalizes the email', () => {
    expect(RegisterRequestSchema.parse(register).email).toBe('ana@kurio.test')
  })

  it.each([
    ['short username', { username: 'an' }],
    ['uppercase username', { username: 'Ana' }],
    ['bad email', { email: 'nope' }],
    ['weak password', { password: 'onlyletters' }],
  ])('register rejects %s', (_label, patch) => {
    expect(RegisterRequestSchema.safeParse({ ...register, ...patch }).success).toBe(false)
  })

  it('login only requires a well-formed email and a non-empty password', () => {
    expect(LoginRequestSchema.safeParse({ email: 'ana@kurio.test', password: 'x' }).success).toBe(
      true,
    )
    expect(LoginRequestSchema.safeParse({ email: 'ana@kurio.test', password: '' }).success).toBe(
      false,
    )
    expect(LoginRequestSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false)
  })
})

describe('ProfileSchema', () => {
  it('accepts a valid profile and a null avatar', () => {
    expect(ProfileSchema.safeParse(profile).success).toBe(true)
    expect(ProfileSchema.safeParse({ ...profile, avatarUrl: null }).success).toBe(true)
  })

  it.each([
    ['missing ensName', { ensName: undefined }],
    ['bad updatedAt', { updatedAt: '2026' }],
    ['numeric nickname', { walletNickname: 3 }],
  ])('rejects %s', (_label, patch) => {
    expect(ProfileSchema.safeParse({ ...profile, ...patch }).success).toBe(false)
  })
})

describe('avatarUrl', () => {
  it.each([
    'data:image/webp;base64,AAAA',
    'data:image/png;base64,iVBORw0KGgo=',
    '/avatars/ana.png',
    'https://cdn.kurio.test/ana.png',
  ])('accepts %s', (avatarUrl) => {
    expect(ProfileSchema.safeParse({ ...profile, avatarUrl }).success).toBe(true)
    expect(AuthResponseSchema.safeParse({ user: { ...user, avatarUrl }, session }).success).toBe(
      true,
    )
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'http://tracker.example/pixel.gif',
    '//tracker.example/pixel.gif',
    'ana.png',
    '',
  ])('rejects %s', (avatarUrl) => {
    expect(ProfileSchema.safeParse({ ...profile, avatarUrl }).success).toBe(false)
    expect(AuthResponseSchema.safeParse({ user: { ...user, avatarUrl }, session }).success).toBe(
      false,
    )
  })
})

describe('profile requests', () => {
  it('requires at least one field to update', () => {
    expect(UpdateProfileRequestSchema.safeParse({}).success).toBe(false)
    expect(UpdateProfileRequestSchema.safeParse({ displayName: 'Ana B' }).success).toBe(true)
    expect(UpdateProfileRequestSchema.safeParse({ displayName: undefined }).success).toBe(false)
  })

  it('applies the field rules to the fields that are present', () => {
    expect(UpdateProfileRequestSchema.safeParse({ ensName: 'ana.com' }).success).toBe(false)
    expect(UpdateProfileRequestSchema.safeParse({ username: 'Ana' }).success).toBe(false)
    expect(UpdateProfileRequestSchema.safeParse({ walletNickname: 'x' }).success).toBe(false)
    expect(UpdateProfileRequestSchema.safeParse({ email: 'nope' }).success).toBe(false)
  })

  it('validates a password change', () => {
    const ok = { currentPassword: 'anything', newPassword: 'Nova@Senha2026' }

    expect(ChangePasswordRequestSchema.safeParse(ok).success).toBe(true)
    expect(ChangePasswordRequestSchema.safeParse({ ...ok, newPassword: 'weak' }).success).toBe(
      false,
    )
    expect(ChangePasswordRequestSchema.safeParse({ ...ok, currentPassword: '' }).success).toBe(
      false,
    )
  })
})

describe('FavoritesSchema', () => {
  it('accepts a list of ids, most recent first', () => {
    expect(FavoritesSchema.safeParse({ nftIds: ['nft_010', 'nft_001'] }).success).toBe(true)
    expect(FavoritesSchema.safeParse({ nftIds: [] }).success).toBe(true)
  })

  it('rejects non-string ids and a missing list', () => {
    expect(FavoritesSchema.safeParse({ nftIds: [1] }).success).toBe(false)
    expect(FavoritesSchema.safeParse({}).success).toBe(false)
  })
})
