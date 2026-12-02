import type * as z from 'zod'
import {
  LoginRequestSchema,
  RegisterRequestSchema,
  type FieldErrorCode,
  type LoginRequest,
  type RegisterRequest,
} from '@/contracts'
import { isApiError } from '@/lib/http/api-error'

/**
 * Validação do formulário (Zod do contrato) e tradução de erros para pt-BR, por campo. Os códigos
 * do servidor (`fieldErrors`) e os do Zod caem nas mesmas mensagens. Falhas sem campo (credenciais,
 * rede, 5xx) viram uma mensagem do formulário.
 */

export type AuthField = 'username' | 'email' | 'password' | 'confirmPassword'
export type FieldMessages = Partial<Record<AuthField, string>>

export interface FormErrors {
  fields: FieldMessages
  /** Falha sem campo associado (credenciais, rede, servidor). */
  form?: string
}

export type Validation<T> = { ok: true; data: T } | { ok: false; errors: FormErrors }

const REQUIRED: Record<AuthField, string> = {
  username: 'Informe um nome de usuário.',
  email: 'Informe seu e-mail.',
  password: 'Informe sua senha.',
  confirmPassword: 'Confirme sua senha.',
}
const INVALID: Record<AuthField, string> = {
  username: 'Use de 3 a 30 caracteres: letras minúsculas, números, "_" ou ".".',
  email: 'Informe um e-mail válido.',
  password: 'A senha deve ter de 8 a 72 caracteres, com ao menos uma letra e um número.',
  confirmPassword: 'As senhas não coincidem.',
}
const TAKEN: Partial<Record<FieldErrorCode, string>> = {
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  USERNAME_TAKEN: 'Este nome de usuário já está em uso.',
}

const AUTH_FIELDS: readonly string[] = ['username', 'email', 'password']
const isAuthField = (key: string): key is AuthField => AUTH_FIELDS.includes(key)

function fieldMessage(field: AuthField, code: FieldErrorCode): string {
  if (code === 'REQUIRED') return REQUIRED[field]
  return TAKEN[code] ?? INVALID[field]
}

/** Em login a senha só precisa existir: credenciais antigas continuam valendo (contracts §3). */
function zodFieldErrors(
  error: z.ZodError,
  values: Partial<Record<AuthField, string>>,
): FieldMessages {
  const fields: FieldMessages = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '')
    if (!isAuthField(key) || fields[key] !== undefined) continue
    fields[key] = (values[key] ?? '') === '' ? REQUIRED[key] : INVALID[key]
  }
  return fields
}

export function validateLogin(values: {
  email: string
  password: string
}): Validation<LoginRequest> {
  const parsed = LoginRequestSchema.safeParse({
    email: values.email.trim(),
    password: values.password,
  })
  if (parsed.success) return { ok: true, data: parsed.data }
  return {
    ok: false,
    errors: { fields: zodFieldErrors(parsed.error, { ...values, email: values.email.trim() }) },
  }
}

export function validateRegister(values: {
  username: string
  email: string
  password: string
  confirmPassword: string
}): Validation<RegisterRequest> {
  const body = {
    username: values.username.trim(),
    email: values.email.trim(),
    password: values.password,
  }
  const parsed = RegisterRequestSchema.safeParse(body)
  const fields: FieldMessages = parsed.success ? {} : zodFieldErrors(parsed.error, { ...body })
  // "Confirmar senha" não vai no corpo: só o cliente a valida (PASSWORDS_DO_NOT_MATCH).
  if (values.confirmPassword === '') fields.confirmPassword = REQUIRED.confirmPassword
  else if (values.confirmPassword !== values.password)
    fields.confirmPassword = INVALID.confirmPassword
  if (parsed.success && Object.keys(fields).length === 0) return { ok: true, data: parsed.data }
  return { ok: false, errors: { fields } }
}

const GENERIC = 'Não foi possível concluir. Tente novamente.'

export function errorsFromApi(error: unknown): FormErrors {
  if (!isApiError(error)) return { fields: {}, form: GENERIC }

  const fields: FieldMessages = {}
  for (const [key, list] of Object.entries(error.fieldErrors ?? {})) {
    const first = list[0]
    if (isAuthField(key) && first) fields[key] = fieldMessage(key, first.code)
  }
  if (Object.keys(fields).length > 0) return { fields }

  if (error.code === 'INVALID_CREDENTIALS') return { fields, form: 'E-mail ou senha incorretos.' }
  if (error.kind === 'network' || error.kind === 'timeout') {
    return { fields, form: 'Não foi possível conectar. Verifique sua conexão e tente novamente.' }
  }
  if (error.status !== undefined && error.status >= 500) {
    return { fields, form: 'Serviço indisponível no momento. Tente novamente em instantes.' }
  }
  return { fields, form: GENERIC }
}
