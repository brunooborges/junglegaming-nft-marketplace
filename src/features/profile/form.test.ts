import { describe, expect, it } from 'vitest'
import type { Profile } from '@/contracts'
import { ApiError, type ApiErrorInit } from '@/lib/http/api-error'
import {
  changedFields,
  errorsFromProfileApi,
  profileToValues,
  validateAvatarFile,
  validatePasswordChange,
  validateProfile,
  type ProfileFormValues,
} from './form'

const PROFILE: Profile = {
  userId: 'usr_a',
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  walletNickname: 'Carteira principal',
  avatarUrl: null,
  updatedAt: '2026-06-01T12:00:00.000Z',
}

function values(patch: Partial<ProfileFormValues> = {}): ProfileFormValues {
  return { ...profileToValues(PROFILE), ...patch }
}

function validOf(input: ProfileFormValues) {
  const result = validateProfile(input)
  if (!result.ok) throw new Error('valores inválidos no teste')
  return result.data
}

function apiError(init: Partial<ApiErrorInit>): ApiError {
  return new ApiError({
    kind: 'http',
    code: 'VALIDATION_ERROR',
    message: 'x',
    status: 400,
    ...init,
  })
}

describe('profileToValues', () => {
  it('shows the ENS name without the .eth suffix', () => {
    expect(profileToValues(PROFILE)).toEqual({
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      email: 'ana@kurio.test',
      ensName: 'ana',
      walletNickname: 'Carteira principal',
    })
  })
})

describe('validateProfile', () => {
  it('normalizes and accepts valid values', () => {
    const result = validateProfile(
      values({ displayName: '  Ana  ', email: ' ANA@Kurio.test ', ensName: 'ANA' }),
    )
    expect(result).toEqual({
      ok: true,
      data: {
        displayName: 'Ana',
        username: 'anaribeiro',
        email: 'ana@kurio.test',
        ensName: 'ana.eth',
        walletNickname: 'Carteira principal',
      },
    })
  })

  it('reports required fields with their own message and the first invalid field', () => {
    const result = validateProfile(values({ displayName: '', email: '' }))
    expect(result).toMatchObject({
      ok: false,
      first: 'displayName',
      errors: { displayName: 'Informe o nome de exibição.', email: 'Informe o e-mail.' },
    })
  })

  it.each([
    ['displayName', 'A', 'Use de 2 a 50 caracteres.'],
    ['username', 'Ana R', 'Use de 3 a 30 caracteres: letras minúsculas, números, "_" ou ".".'],
    ['email', 'sem-arroba', 'Informe um e-mail válido.'],
    ['ensName', 'a b', 'Use um nome ENS válido, como nome.eth.'],
    ['walletNickname', 'x', 'Use de 2 a 30 caracteres.'],
  ] as const)('rejects an invalid %s', (field, value, message) => {
    const result = validateProfile(values({ [field]: value }))
    expect(result).toMatchObject({ ok: false, first: field, errors: { [field]: message } })
  })

  it('orders the first error by the reading order of the form', () => {
    const result = validateProfile(values({ walletNickname: '', username: '' }))
    expect(result).toMatchObject({ ok: false, first: 'username' })
  })
})

describe('changedFields', () => {
  it('returns only what differs from the saved profile', () => {
    expect(changedFields(PROFILE, validOf(values({ displayName: 'Ana B.' })))).toEqual({
      displayName: 'Ana B.',
    })
  })

  it('returns an empty object when nothing changed', () => {
    expect(changedFields(PROFILE, validOf(values()))).toEqual({})
  })
})

describe('validatePasswordChange', () => {
  it('is skipped when every password field is empty', () => {
    expect(
      validatePasswordChange({ currentPassword: '', newPassword: '', confirmPassword: '' }),
    ).toEqual({ ok: true, data: null })
  })

  it('requires the current password and a confirmation once any field is filled', () => {
    const result = validatePasswordChange({
      currentPassword: '',
      newPassword: 'Nova@12345',
      confirmPassword: '',
    })
    expect(result).toMatchObject({
      ok: false,
      first: 'currentPassword',
      errors: {
        currentPassword: 'Informe a senha atual.',
        confirmPassword: 'Confirme a nova senha.',
      },
    })
  })

  it('rejects a weak new password and a mismatching confirmation', () => {
    expect(
      validatePasswordChange({
        currentPassword: 'Ana@Kurio2026',
        newPassword: 'curta',
        confirmPassword: 'curta',
      }),
    ).toMatchObject({
      ok: false,
      errors: {
        newPassword: 'A senha deve ter de 8 a 72 caracteres, com ao menos uma letra e um número.',
      },
    })
    expect(
      validatePasswordChange({
        currentPassword: 'Ana@Kurio2026',
        newPassword: 'Nova@12345',
        confirmPassword: 'Nova@12346',
      }),
    ).toMatchObject({ ok: false, errors: { confirmPassword: 'As senhas não coincidem.' } })
  })

  it('returns the request body when valid', () => {
    expect(
      validatePasswordChange({
        currentPassword: 'Ana@Kurio2026',
        newPassword: 'Nova@12345',
        confirmPassword: 'Nova@12345',
      }),
    ).toEqual({ ok: true, data: { currentPassword: 'Ana@Kurio2026', newPassword: 'Nova@12345' } })
  })
})

describe('validateAvatarFile', () => {
  const MB = 1024 * 1024
  const file = (type: string, size: number): File =>
    Object.defineProperty(new File(['x'], 'a.img', { type }), 'size', { value: size })

  it('accepts png, jpeg and webp up to 2 MB', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
      expect(validateAvatarFile(file(type, 2 * MB))).toBeNull()
    }
  })

  it('rejects other types and files over 2 MB with a clear message', () => {
    expect(validateAvatarFile(file('image/gif', 10))).toBe('Use uma imagem PNG, JPEG ou WebP.')
    expect(validateAvatarFile(file('application/pdf', 10))).toBe(
      'Use uma imagem PNG, JPEG ou WebP.',
    )
    expect(validateAvatarFile(file('image/png', 2 * MB + 1))).toBe(
      'A imagem deve ter no máximo 2 MB.',
    )
  })
})

describe('errorsFromProfileApi', () => {
  it('maps server field errors to pt-BR messages per field', () => {
    const error = apiError({
      status: 409,
      code: 'USERNAME_TAKEN',
      fieldErrors: {
        username: [{ code: 'USERNAME_TAKEN', message: 'taken' }],
        email: [{ code: 'EMAIL_TAKEN', message: 'taken' }],
        ensName: [{ code: 'ENS_INVALID', message: 'bad' }],
        currentPassword: [{ code: 'INVALID_CURRENT_PASSWORD', message: 'bad' }],
        newPassword: [{ code: 'SAME_AS_CURRENT', message: 'same' }],
        file: [{ code: 'TOO_LONG', message: 'big' }],
      },
    })
    expect(errorsFromProfileApi(error)).toEqual({
      fields: {
        username: 'Este nome de usuário já está em uso.',
        email: 'Este e-mail já está em uso.',
        ensName: 'Use um nome ENS válido, como nome.eth.',
        currentPassword: 'Senha atual incorreta.',
        newPassword: 'A nova senha deve ser diferente da atual.',
        file: 'A imagem deve ter no máximo 2 MB.',
      },
    })
  })

  it('maps avatar error codes that come without field errors', () => {
    expect(errorsFromProfileApi(apiError({ code: 'AVATAR_TYPE' })).fields.file).toBe(
      'Use uma imagem PNG, JPEG ou WebP.',
    )
    expect(errorsFromProfileApi(apiError({ code: 'AVATAR_TOO_LARGE' })).fields.file).toBe(
      'A imagem deve ter no máximo 2 MB.',
    )
  })

  it('turns connectivity and server failures into a form message', () => {
    expect(errorsFromProfileApi(apiError({ kind: 'network', code: 'NETWORK_ERROR' })).form).toBe(
      'Não foi possível conectar. Verifique sua conexão e tente novamente.',
    )
    expect(errorsFromProfileApi(apiError({ status: 503, code: 'SERVICE_UNAVAILABLE' })).form).toBe(
      'Serviço indisponível no momento. Tente novamente em instantes.',
    )
    expect(errorsFromProfileApi(new Error('boom')).form).toBe(
      'Não foi possível concluir. Tente novamente.',
    )
  })
})
