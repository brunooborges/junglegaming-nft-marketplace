import {
  ENS_NAME_PATTERN,
  WalletFieldsInputSchema,
  isValidWalletAddress,
  type FieldErrorCode,
  type Network,
  type Wallet,
  type WalletFields,
  type WalletType,
} from '@/contracts'
import { ensFromLabel, ensLabelOf } from '@/lib/ens'
import { isApiError } from '@/lib/http/api-error'

/**
 * Formulário de carteira (Figma 9:1670, F2): os mesmos campos para a principal e a secundária.
 * Cliente e servidor aplicam as mesmas regras (docs/contracts.md §3, WAL-2/WAL-3); aqui ficam a
 * validação com o schema do contrato e as mensagens em pt-BR. Funções puras, sem React.
 */

export interface WalletFormValues {
  displayName: string
  nickname: string
  network: Network | ''
  profileName: string
  address: string
  /** Opcional: vazio vira `null` na requisição. */
  secondaryEnsOrAddress: string
  walletType: WalletType | ''
  referralCode: string
  email: string
  /** Só o rótulo: o seletor ".eth" do Figma é fixo. */
  ensName: string
}

export type WalletField = keyof WalletFormValues
export type WalletErrors = Partial<Record<WalletField, string>>

/** Ordem de leitura e de tabulação: linha a linha, como as duas colunas do Figma. */
export const WALLET_FIELD_ORDER: readonly WalletField[] = [
  'displayName',
  'nickname',
  'network',
  'profileName',
  'address',
  'secondaryEnsOrAddress',
  'walletType',
  'referralCode',
  'email',
  'ensName',
]

const EMPTY: WalletFormValues = {
  displayName: '',
  nickname: '',
  network: '',
  profileName: '',
  address: '',
  secondaryEnsOrAddress: '',
  walletType: '',
  referralCode: '',
  email: '',
  ensName: '',
}

/** Formulário vazio; `prefill` entrega o que já se sabe do coletor (e-mail, nome...). */
export function emptyWalletValues(prefill: Partial<WalletFormValues> = {}): WalletFormValues {
  return { ...EMPTY, ...prefill }
}

export function walletToValues(wallet: Wallet): WalletFormValues {
  return {
    displayName: wallet.displayName,
    nickname: wallet.nickname,
    network: wallet.network,
    profileName: wallet.profileName,
    address: wallet.address,
    secondaryEnsOrAddress: wallet.secondaryEnsOrAddress ?? '',
    walletType: wallet.walletType,
    referralCode: wallet.referralCode,
    email: wallet.email,
    ensName: ensLabelOf(wallet.ensName),
  }
}

const REQUIRED: Record<WalletField, string> = {
  displayName: 'Informe o nome de exibição.',
  nickname: 'Informe o apelido da carteira.',
  network: 'Selecione uma rede.',
  profileName: 'Informe o nome do perfil.',
  address: 'Informe o endereço da carteira.',
  secondaryEnsOrAddress: 'Informe um ENS (.eth) ou endereço válido.',
  walletType: 'Selecione o tipo de carteira.',
  referralCode: 'Informe o código de indicação.',
  email: 'Informe o e-mail.',
  ensName: 'Informe o nome ENS.',
}

const INVALID: Record<WalletField, string> = {
  displayName: 'Use de 2 a 50 caracteres.',
  nickname: 'Use de 2 a 30 caracteres.',
  network: 'Selecione uma rede.',
  profileName: 'Use de 2 a 50 caracteres.',
  address: 'Endereço inválido para a rede selecionada.',
  secondaryEnsOrAddress: 'Informe um ENS (.eth) ou endereço válido.',
  walletType: 'Selecione o tipo de carteira.',
  referralCode: 'Use de 4 a 20 caracteres: letras maiúsculas, números ou "-".',
  email: 'Informe um e-mail válido.',
  ensName: 'Use um nome ENS válido, como nome.eth.',
}

const isWalletField = (key: string): key is WalletField =>
  (WALLET_FIELD_ORDER as readonly string[]).includes(key)

export type WalletValidation =
  { ok: true; data: WalletFields } | { ok: false; errors: WalletErrors; first: WalletField }

/** O que o usuário digitou, normalizado (trim, e-mail e ENS em minúsculas, indicação em maiúsculas). */
function normalized(values: WalletFormValues): Record<WalletField, string> {
  return {
    displayName: values.displayName.trim(),
    nickname: values.nickname.trim(),
    network: values.network,
    profileName: values.profileName.trim(),
    address: values.address.trim(),
    secondaryEnsOrAddress: values.secondaryEnsOrAddress.trim(),
    walletType: values.walletType,
    referralCode: values.referralCode.trim().toUpperCase(),
    email: values.email.trim().toLowerCase(),
    ensName: ensFromLabel(values.ensName),
  }
}

/** Secundária opcional: ENS (.eth) ou endereço válido na rede (o schema só a confere com a rede). */
function secondaryProblem(data: Record<WalletField, string>): boolean {
  const { secondaryEnsOrAddress: secondary, network } = data
  if (secondary === '') return false
  if (ENS_NAME_PATTERN.test(secondary)) return false
  return network === '' || !isValidWalletAddress(network as Network, secondary)
}

/** Valida com o schema do contrato (WAL-2). Vazio é "obrigatório" mesmo que o schema reprove o formato. */
export function validateWallet(values: WalletFormValues): WalletValidation {
  const data = normalized(values)
  const errors: WalletErrors = {}
  for (const field of WALLET_FIELD_ORDER) {
    if (field !== 'secondaryEnsOrAddress' && data[field] === '') errors[field] = REQUIRED[field]
  }
  if (secondaryProblem(data)) errors.secondaryEnsOrAddress = INVALID.secondaryEnsOrAddress

  const parsed = WalletFieldsInputSchema.safeParse({
    ...data,
    secondaryEnsOrAddress: data.secondaryEnsOrAddress === '' ? null : data.secondaryEnsOrAddress,
  })
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '')
      if (isWalletField(key) && errors[key] === undefined) errors[key] = INVALID[key]
    }
  }

  const first = WALLET_FIELD_ORDER.find((field) => errors[field] !== undefined)
  if (parsed.success && first === undefined) {
    return {
      ok: true,
      data: { ...parsed.data, secondaryEnsOrAddress: parsed.data.secondaryEnsOrAddress ?? null },
    }
  }
  return { ok: false, errors, first: first ?? 'displayName' }
}

/** Só o que mudou em relação à carteira salva (WAL-3 aceita campos parciais). */
export function changedWalletFields(wallet: Wallet, next: WalletFields): Partial<WalletFields> {
  const changes: Record<string, unknown> = {}
  const current: WalletFields = { ...wallet, secondaryEnsOrAddress: wallet.secondaryEnsOrAddress }
  for (const field of WALLET_FIELD_ORDER) {
    if (next[field] !== current[field]) changes[field] = next[field]
  }
  return changes
}

export interface WalletApiErrors {
  fields: WalletErrors
  /** Falha sem campo associado (conflito de papel, rede, servidor). */
  form?: string
}

const GENERIC = 'Não foi possível concluir. Tente novamente.'
const DUPLICATE_ADDRESS = 'Este endereço já está cadastrado em outra carteira.'

const SERVER_MESSAGES: Partial<Record<FieldErrorCode, string>> = {
  REFERRAL_CODE_INVALID: 'Código de indicação não reconhecido.',
  ENS_INVALID: INVALID.ensName,
}

function serverMessage(field: WalletField, code: FieldErrorCode, duplicate: boolean): string {
  if (field === 'address' && duplicate) return DUPLICATE_ADDRESS
  const specific = SERVER_MESSAGES[code]
  if (specific !== undefined && (field === 'referralCode' || field === 'ensName')) return specific
  return code === 'REQUIRED' ? REQUIRED[field] : INVALID[field]
}

const FORM_MESSAGES: Record<string, string> = {
  WALLET_ROLE_TAKEN: 'Você já tem uma carteira neste papel. Atualize a página para editá-la.',
  PRIMARY_WALLET_REQUIRED: 'Cadastre a carteira principal antes da secundária.',
}

/** Erros do servidor (`fieldErrors` e códigos de conflito) → mensagens por campo ou do formulário. */
export function errorsFromWalletApi(error: unknown): WalletApiErrors {
  if (!isApiError(error)) return { fields: {}, form: GENERIC }

  const fields: WalletErrors = {}
  const duplicate = error.code === 'WALLET_ADDRESS_DUPLICATE'
  for (const [key, list] of Object.entries(error.fieldErrors ?? {})) {
    const first = list[0]
    if (isWalletField(key) && first !== undefined) {
      fields[key] = serverMessage(key, first.code, duplicate)
    }
  }
  if (Object.keys(fields).length > 0) return { fields }

  const conflict = FORM_MESSAGES[error.code]
  if (conflict !== undefined) return { fields, form: conflict }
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
