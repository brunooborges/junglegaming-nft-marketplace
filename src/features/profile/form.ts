import {
  ChangePasswordRequestSchema,
  UpdateProfileRequestSchema,
  type ChangePasswordRequest,
  type FieldErrorCode,
  type Profile,
  type UpdateProfileRequest,
} from '@/contracts'
import { ensFromLabel, ensLabelOf } from '@/lib/ens'
import { isApiError } from '@/lib/http/api-error'

/**
 * Formulário do perfil (Figma 9:1238, F4/F7): dados do coletor, avatar e troca de senha. Cliente e
 * servidor aplicam as mesmas regras (docs/contracts.md §3); aqui ficam a validação com os schemas do
 * contrato e as mensagens em pt-BR. Funções puras, sem React.
 */

export interface ProfileFormValues {
  displayName: string
  username: string
  email: string
  /** Só o rótulo: o seletor ".eth" do Figma é fixo (`ensFromLabel` completa). */
  ensName: string
  walletNickname: string
}

export type ProfileField = keyof ProfileFormValues
export type PasswordField = 'currentPassword' | 'newPassword' | 'confirmPassword'
/** `file` = avatar. */
export type ProfileErrorField = ProfileField | PasswordField | 'file'
export type ProfileErrors = Partial<Record<ProfileErrorField, string>>

/** Ordem de leitura e de tabulação: linha a linha, como as duas colunas do Figma. */
export const PROFILE_FIELD_ORDER: readonly ProfileField[] = [
  'displayName',
  'username',
  'email',
  'ensName',
  'walletNickname',
]
export const PASSWORD_FIELD_ORDER: readonly PasswordField[] = [
  'currentPassword',
  'newPassword',
  'confirmPassword',
]

export interface PasswordFormValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export function emptyPasswordValues(): PasswordFormValues {
  return { currentPassword: '', newPassword: '', confirmPassword: '' }
}

export function profileToValues(profile: Profile): ProfileFormValues {
  return {
    displayName: profile.displayName,
    username: profile.username,
    email: profile.email,
    ensName: ensLabelOf(profile.ensName),
    walletNickname: profile.walletNickname,
  }
}

const REQUIRED: Record<ProfileField, string> = {
  displayName: 'Informe o nome de exibição.',
  username: 'Informe o nome de usuário.',
  email: 'Informe o e-mail.',
  ensName: 'Informe o nome ENS.',
  walletNickname: 'Informe o apelido da carteira.',
}

const INVALID: Record<ProfileField, string> = {
  displayName: 'Use de 2 a 50 caracteres.',
  username: 'Use de 3 a 30 caracteres: letras minúsculas, números, "_" ou ".".',
  email: 'Informe um e-mail válido.',
  ensName: 'Use um nome ENS válido, como nome.eth.',
  walletNickname: 'Use de 2 a 30 caracteres.',
}

const WEAK_PASSWORD = 'A senha deve ter de 8 a 72 caracteres, com ao menos uma letra e um número.'
const AVATAR_TYPE_MESSAGE = 'Use uma imagem PNG, JPEG ou WebP.'
const AVATAR_SIZE_MESSAGE = 'A imagem deve ter no máximo 2 MB.'

const SERVER_MESSAGES: Partial<Record<FieldErrorCode, string>> = {
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  USERNAME_TAKEN: 'Este nome de usuário já está em uso.',
  INVALID_CURRENT_PASSWORD: 'Senha atual incorreta.',
  SAME_AS_CURRENT: 'A nova senha deve ser diferente da atual.',
  WEAK_PASSWORD,
  PASSWORDS_DO_NOT_MATCH: 'As senhas não coincidem.',
}

export type ProfileValidation =
  | { ok: true; data: Required<UpdateProfileRequest> }
  | { ok: false; errors: ProfileErrors; first: ProfileField }

const isProfileField = (key: string): key is ProfileField =>
  (PROFILE_FIELD_ORDER as readonly string[]).includes(key)

/** Valida com o schema do contrato (PRF-2) depois de normalizar (trim, e-mail e ENS em minúsculas). */
export function validateProfile(values: ProfileFormValues): ProfileValidation {
  const normalized: Record<ProfileField, string> = {
    displayName: values.displayName.trim(),
    username: values.username.trim(),
    email: values.email.trim().toLowerCase(),
    ensName: ensFromLabel(values.ensName),
    walletNickname: values.walletNickname.trim(),
  }
  const parsed = UpdateProfileRequestSchema.safeParse(normalized)
  const errors: ProfileErrors = {}
  // Campo vazio é "obrigatório" mesmo que o schema o rejeite por formato.
  for (const field of PROFILE_FIELD_ORDER) {
    if (normalized[field] === '') errors[field] = REQUIRED[field]
  }
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '')
      if (isProfileField(key) && errors[key] === undefined) errors[key] = INVALID[key]
    }
  }
  const first = PROFILE_FIELD_ORDER.find((field) => errors[field] !== undefined)
  if (parsed.success && first === undefined) {
    return { ok: true, data: parsed.data as Required<UpdateProfileRequest> }
  }
  return { ok: false, errors, first: first ?? 'displayName' }
}

/** Só o que mudou em relação ao perfil salvo (PRF-2 exige ao menos um campo). */
export function changedFields(
  profile: Profile,
  next: Required<UpdateProfileRequest>,
): UpdateProfileRequest {
  const changes: UpdateProfileRequest = {}
  for (const field of PROFILE_FIELD_ORDER) {
    if (next[field] !== profile[field]) changes[field] = next[field]
  }
  return changes
}

export type PasswordValidation =
  | { ok: true; data: ChangePasswordRequest | null }
  | { ok: false; errors: ProfileErrors; first: PasswordField }

/**
 * Troca de senha opcional: com os três campos vazios não há o que enviar. Basta preencher um para
 * exigir os três (senha atual, nova válida e confirmação igual); a confirmação só existe no cliente.
 */
export function validatePasswordChange(values: PasswordFormValues): PasswordValidation {
  const touched = PASSWORD_FIELD_ORDER.some((field) => values[field] !== '')
  if (!touched) return { ok: true, data: null }

  const errors: ProfileErrors = {}
  if (values.currentPassword === '') errors.currentPassword = 'Informe a senha atual.'
  if (values.newPassword === '') {
    errors.newPassword = 'Informe a nova senha.'
  } else if (!ChangePasswordRequestSchema.shape.newPassword.safeParse(values.newPassword).success) {
    errors.newPassword = WEAK_PASSWORD
  }
  if (values.confirmPassword === '') errors.confirmPassword = 'Confirme a nova senha.'
  else if (values.confirmPassword !== values.newPassword) {
    errors.confirmPassword = 'As senhas não coincidem.'
  }

  const first = PASSWORD_FIELD_ORDER.find((field) => errors[field] !== undefined)
  if (first !== undefined) return { ok: false, errors, first }
  return {
    ok: true,
    data: { currentPassword: values.currentPassword, newPassword: values.newPassword },
  }
}

const AVATAR_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp']
const AVATAR_MAX_BYTES = 2 * 1024 * 1024

/** Tipo e tamanho antes de enviar (PRF-3); `null` = aceito. O servidor valida de novo. */
export function validateAvatarFile(file: File): string | null {
  if (!AVATAR_TYPES.includes(file.type)) return AVATAR_TYPE_MESSAGE
  if (file.size > AVATAR_MAX_BYTES) return AVATAR_SIZE_MESSAGE
  return null
}

export interface ProfileApiErrors {
  fields: ProfileErrors
  /** Falha sem campo associado (rede, servidor). */
  form?: string
}

const GENERIC = 'Não foi possível concluir. Tente novamente.'
const API_FIELDS: readonly string[] = [...PROFILE_FIELD_ORDER, ...PASSWORD_FIELD_ORDER, 'file']
const isErrorField = (key: string): key is ProfileErrorField => API_FIELDS.includes(key)

function serverMessage(field: ProfileErrorField, code: FieldErrorCode): string {
  if (field === 'file') return code === 'TOO_LONG' ? AVATAR_SIZE_MESSAGE : AVATAR_TYPE_MESSAGE
  const specific = SERVER_MESSAGES[code]
  if (specific !== undefined) return specific
  if (field === 'currentPassword' || field === 'confirmPassword') return GENERIC
  if (field === 'newPassword') return WEAK_PASSWORD
  return code === 'REQUIRED' ? REQUIRED[field] : INVALID[field]
}

/** Erros do servidor (`fieldErrors` e códigos de avatar) → mensagens por campo ou do formulário. */
export function errorsFromProfileApi(error: unknown): ProfileApiErrors {
  if (!isApiError(error)) return { fields: {}, form: GENERIC }

  const fields: ProfileErrors = {}
  for (const [key, list] of Object.entries(error.fieldErrors ?? {})) {
    const first = list[0]
    if (isErrorField(key) && first !== undefined) fields[key] = serverMessage(key, first.code)
  }
  if (Object.keys(fields).length > 0) return { fields }

  if (error.code === 'AVATAR_TYPE') return { fields: { file: AVATAR_TYPE_MESSAGE } }
  if (error.code === 'AVATAR_TOO_LARGE') return { fields: { file: AVATAR_SIZE_MESSAGE } }
  if (error.kind === 'network' || error.kind === 'timeout') {
    return {
      fields,
      form: 'Não foi possível conectar. Verifique sua conexão e tente novamente.',
    }
  }
  if (error.status !== undefined && error.status >= 500) {
    return { fields, form: 'Serviço indisponível no momento. Tente novamente em instantes.' }
  }
  return { fields, form: GENERIC }
}
