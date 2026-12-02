import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/http/api-error'
import { errorsFromApi, validateLogin, validateRegister } from './form-errors'

const VALID_REGISTER = {
  username: 'carlos.dev',
  email: 'Carlos@Kurio.test',
  password: 'Carlos2026x',
  confirmPassword: 'Carlos2026x',
}

describe('validateLogin', () => {
  it('returns the normalized body for valid values', () => {
    expect(validateLogin({ email: ' Ana@Kurio.test ', password: 'x' })).toEqual({
      ok: true,
      data: { email: 'ana@kurio.test', password: 'x' },
    })
  })

  it('asks for both fields when they are empty', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      ok: false,
      errors: { fields: { email: 'Informe seu e-mail.', password: 'Informe sua senha.' } },
    })
  })

  it('rejects a malformed e-mail', () => {
    const result = validateLogin({ email: 'sem-arroba', password: 'x' })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.fields.email).toBeDefined()
  })
})

describe('validateRegister', () => {
  it('returns the body without confirmPassword', () => {
    expect(validateRegister(VALID_REGISTER)).toEqual({
      ok: true,
      data: { username: 'carlos.dev', email: 'carlos@kurio.test', password: 'Carlos2026x' },
    })
  })

  it('flags every invalid field at once', () => {
    const result = validateRegister({
      username: 'Ab',
      email: 'x',
      password: 'curta',
      confirmPassword: '',
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(Object.keys(result.errors.fields).sort()).toEqual([
      'confirmPassword',
      'email',
      'password',
      'username',
    ])
  })

  it('flags a confirmation that differs (client only)', () => {
    const result = validateRegister({ ...VALID_REGISTER, confirmPassword: 'Outra2026x' })

    expect(result).toEqual({
      ok: false,
      errors: { fields: { confirmPassword: 'As senhas não coincidem.' } },
    })
  })

  it.each([
    ['empty username', { username: '' }, 'username'],
    ['uppercase username', { username: 'Carlos' }, 'username'],
    [
      'password without a digit',
      { password: 'SemNumeros', confirmPassword: 'SemNumeros' },
      'password',
    ],
    ['password too short', { password: 'a1', confirmPassword: 'a1' }, 'password'],
  ])('rejects %s', (_label, patch, field) => {
    const result = validateRegister({ ...VALID_REGISTER, ...patch })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.fields).toHaveProperty(field)
  })
})

describe('errorsFromApi', () => {
  const http = (code: ApiError['code'], status: number, fieldErrors?: ApiError['fieldErrors']) =>
    new ApiError({ kind: 'http', code, status, message: 'msg do servidor', fieldErrors })

  it('maps 409 conflicts to the field that clashed', () => {
    const errors = errorsFromApi(
      http('EMAIL_TAKEN', 409, {
        email: [{ code: 'EMAIL_TAKEN', message: 'Este e-mail já está em uso.' }],
        username: [{ code: 'USERNAME_TAKEN', message: 'x' }],
      }),
    )

    expect(errors.fields).toEqual({
      email: 'Este e-mail já está em uso.',
      username: 'Este nome de usuário já está em uso.',
    })
    expect(errors.form).toBeUndefined()
  })

  it('maps server validation errors per field', () => {
    const errors = errorsFromApi(
      http('VALIDATION_ERROR', 400, { password: [{ code: 'WEAK_PASSWORD', message: 'x' }] }),
    )

    expect(errors.fields.password).toMatch(/8 a 72 caracteres/)
  })

  it('ignores field errors for fields the form does not have', () => {
    const errors = errorsFromApi(
      http('VALIDATION_ERROR', 400, { 'X-Guest-Id': [{ code: 'INVALID_FORMAT', message: 'x' }] }),
    )

    expect(errors.fields).toEqual({})
    expect(errors.form).toBeDefined()
  })

  it('shows a form-level message for wrong credentials', () => {
    expect(errorsFromApi(http('INVALID_CREDENTIALS', 401))).toEqual({
      fields: {},
      form: 'E-mail ou senha incorretos.',
    })
  })

  it('shows a connectivity message for network and timeout failures', () => {
    for (const code of ['NETWORK_ERROR', 'TIMEOUT'] as const) {
      const error = new ApiError({
        kind: code === 'TIMEOUT' ? 'timeout' : 'network',
        code,
        message: 'x',
      })
      expect(errorsFromApi(error).form).toMatch(/conex/i)
    }
  })

  it('shows an unavailable message for 5xx', () => {
    expect(errorsFromApi(http('SERVICE_UNAVAILABLE', 503)).form).toMatch(/indispon/i)
    expect(errorsFromApi(http('INTERNAL_ERROR', 500)).form).toMatch(/indispon/i)
  })

  it('falls back to a generic message for anything else, including non-ApiErrors', () => {
    expect(errorsFromApi(new Error('boom')).form).toBe(
      'Não foi possível concluir. Tente novamente.',
    )
  })
})
