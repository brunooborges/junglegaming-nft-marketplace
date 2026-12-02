import type * as z from 'zod'
import {
  FIELD_ERROR_CODES,
  type FieldError,
  type FieldErrorCode,
  type FieldErrors,
} from '@/contracts'

/**
 * ZodError → `FieldErrors` do contrato (§2). As regras de formulário dos schemas são checks
 * simples do Zod; o código de `FieldErrorCode` vem do tipo do issue e do nome do campo
 * (senha → WEAK_PASSWORD, ensName → ENS_INVALID, address → ADDRESS_INVALID…).
 */

export const ROOT_FIELD = '_'

const MESSAGES: Record<FieldErrorCode, string> = {
  REQUIRED: 'Campo obrigatório.',
  INVALID_FORMAT: 'Formato inválido.',
  TOO_SHORT: 'Valor curto demais.',
  TOO_LONG: 'Valor longo demais.',
  OUT_OF_RANGE: 'Valor fora do intervalo permitido.',
  WEAK_PASSWORD: 'A senha deve ter de 8 a 72 caracteres, com ao menos uma letra e um número.',
  PASSWORDS_DO_NOT_MATCH: 'As senhas não coincidem.',
  SAME_AS_CURRENT: 'A nova senha deve ser diferente da atual.',
  INVALID_CURRENT_PASSWORD: 'Senha atual incorreta.',
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  USERNAME_TAKEN: 'Este nome de usuário já está em uso.',
  ENS_INVALID: 'Informe um nome ENS válido (ex.: ana.eth).',
  ADDRESS_INVALID: 'Endereço inválido para a rede selecionada.',
  REFERRAL_CODE_INVALID: 'Código de indicação inválido.',
  MISMATCH_WITH_QUOTE: 'Os dados não correspondem à cotação.',
}

export function fieldError(
  code: FieldErrorCode,
  params?: Record<string, string | number>,
): FieldError {
  return { code, message: MESSAGES[code], ...(params ? { params } : {}) }
}

const PASSWORD_FIELDS = new Set(['password', 'newPassword'])
const LEAF_FORMAT_CODES: Record<string, FieldErrorCode> = {
  ensName: 'ENS_INVALID',
  address: 'ADDRESS_INVALID',
  secondaryEnsOrAddress: 'ADDRESS_INVALID',
  referralCode: 'REFERRAL_CODE_INVALID',
}

function isFieldErrorCode(value: string): value is FieldErrorCode {
  return (FIELD_ERROR_CODES as readonly string[]).includes(value)
}

function limitOf(issue: z.core.$ZodIssue, key: 'minimum' | 'maximum'): number | undefined {
  const value = (issue as unknown as Record<string, unknown>)[key]
  return typeof value === 'number' ? value : undefined
}

/** Opções para `safeParse`: o issue carrega o valor recebido, e só assim "ausente" é detectável. */
export const REPORT_INPUT = { reportInput: true } as const

/** Campo ausente: o issue traz `input` e ele é `undefined` (exige `REPORT_INPUT`). */
function isMissing(issue: z.core.$ZodIssue): boolean {
  return Object.hasOwn(issue, 'input') && (issue as { input?: unknown }).input === undefined
}

function codeFor(issue: z.core.$ZodIssue, leaf: string): FieldError {
  const origin = (issue as { origin?: string }).origin
  switch (issue.code) {
    case 'invalid_type':
      return fieldError(isMissing(issue) ? 'REQUIRED' : 'INVALID_FORMAT')
    case 'too_small': {
      const min = limitOf(issue, 'minimum')
      if (origin !== 'string') return fieldError('OUT_OF_RANGE')
      if (min === 1) return fieldError('REQUIRED')
      if (PASSWORD_FIELDS.has(leaf)) return fieldError('WEAK_PASSWORD')
      return fieldError('TOO_SHORT', min === undefined ? undefined : { min })
    }
    case 'too_big': {
      const max = limitOf(issue, 'maximum')
      if (origin !== 'string') return fieldError('OUT_OF_RANGE')
      if (PASSWORD_FIELDS.has(leaf)) return fieldError('WEAK_PASSWORD')
      return fieldError('TOO_LONG', max === undefined ? undefined : { max })
    }
    case 'invalid_format': {
      if (PASSWORD_FIELDS.has(leaf)) return fieldError('WEAK_PASSWORD')
      return fieldError(LEAF_FORMAT_CODES[leaf] ?? 'INVALID_FORMAT')
    }
    case 'custom': {
      if (isFieldErrorCode(issue.message)) return fieldError(issue.message)
      return fieldError(issue.message.includes('ao menos um campo') ? 'REQUIRED' : 'INVALID_FORMAT')
    }
    default:
      return fieldError('INVALID_FORMAT')
  }
}

/** Chave desconhecida pesa muito: um ramo que rejeita o que o cliente enviou é o ramo errado. */
const UNRECOGNIZED_KEY_COST = 100

function issueCost(issues: readonly z.core.$ZodIssue[]): number {
  return issues.reduce(
    (sum, issue) =>
      sum + (issue.code === 'unrecognized_keys' ? UNRECOGNIZED_KEY_COST * issue.keys.length : 1),
    0,
  )
}

/** Em uniões, o ramo com menos problemas é o mais provável de ser o pretendido. */
function expand(issues: readonly z.core.$ZodIssue[], prefix: readonly PropertyKey[]): Flat[] {
  const flat: Flat[] = []
  for (const issue of issues) {
    const path = [...prefix, ...issue.path]
    if (issue.code === 'invalid_union') {
      const branches = issue.errors
      if (branches.length === 0) {
        flat.push({ path, issue })
        continue
      }
      const best = branches.reduce((a, b) => (issueCost(b) < issueCost(a) ? b : a))
      flat.push(...expand(best, path))
    } else if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) flat.push({ path: [...path, key], issue })
    } else {
      flat.push({ path, issue })
    }
  }
  return flat
}

interface Flat {
  path: readonly PropertyKey[]
  issue: z.core.$ZodIssue
}

export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
  const result: Record<string, FieldError[]> = {}
  for (const { path, issue } of expand(error.issues, [])) {
    const key = path.length === 0 ? ROOT_FIELD : path.map(String).join('.')
    const leaf = String(path[path.length - 1] ?? ROOT_FIELD)
    const entry = codeFor(issue, leaf)
    const list = (result[key] ??= [])
    if (!list.some((existing) => existing.code === entry.code)) list.push(entry)
  }
  return result
}
