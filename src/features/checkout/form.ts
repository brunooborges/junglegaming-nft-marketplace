import {
  CollectorSchema,
  ENS_NAME_PATTERN,
  WalletFieldsInputSchema,
  isValidWalletAddress,
  type Collector,
  type FieldErrors,
  type Network,
  type Profile,
  type Wallet,
  type WalletFields,
  type WalletType,
} from '@/contracts'

/**
 * Formulário do checkout (Figma 11:2862 e F3): dados do coletor + campos da carteira. Com carteira
 * cadastrada os campos da carteira vêm dela e ficam travados (D4); sem carteira, ou com "Usar outra
 * carteira?", são digitados e viram uma `WalletSelection` `oneOff` (D5). Cliente e servidor aplicam as
 * mesmas regras (docs/contracts.md §3); aqui ficam só as mensagens em pt-BR.
 */

export interface CheckoutFormValues {
  displayName: string
  username: string
  profileName: string
  email: string
  ensName: string
  referralCode: string
  note: string
  network: Network | ''
  address: string
  secondaryEnsOrAddress: string
  walletType: WalletType | ''
}

export type FormField = keyof CheckoutFormValues
export type FormErrors = Partial<Record<FormField, string>>

/** Ordem de leitura e de tabulação: linha a linha, como as duas colunas do Figma. */
export const FORM_FIELD_ORDER: readonly FormField[] = [
  'displayName',
  'username',
  'network',
  'profileName',
  'address',
  'secondaryEnsOrAddress',
  'walletType',
  'referralCode',
  'email',
  'ensName',
  'note',
]

/** Campos que vêm da carteira cadastrada e ficam travados (D4). */
export const WALLET_FIELDS: readonly FormField[] = [
  'network',
  'address',
  'secondaryEnsOrAddress',
  'walletType',
]

export function emptyForm(): CheckoutFormValues {
  return {
    displayName: '',
    username: '',
    profileName: '',
    email: '',
    ensName: '',
    referralCode: '',
    note: '',
    network: '',
    address: '',
    secondaryEnsOrAddress: '',
    walletType: '',
  }
}

type WalletFormFields = Pick<
  CheckoutFormValues,
  'network' | 'address' | 'secondaryEnsOrAddress' | 'walletType'
>

/** Campos travados de uma carteira cadastrada. */
export function walletFieldsOf(wallet: Wallet): WalletFormFields {
  return {
    network: wallet.network,
    address: wallet.address,
    secondaryEnsOrAddress: wallet.secondaryEnsOrAddress ?? '',
    walletType: wallet.walletType,
  }
}

/** Campos da carteira vazios (início de uma carteira avulsa). */
export function emptyWalletFields(): WalletFormFields {
  return { network: '', address: '', secondaryEnsOrAddress: '', walletType: '' }
}

/** Pré-preenche do perfil (coletor) e da carteira (nome do perfil, indicação e campos travados). */
export function prefillForm(
  profile: Profile | undefined,
  wallet: Wallet | null,
): CheckoutFormValues {
  const fromProfile =
    profile === undefined
      ? {}
      : {
          displayName: profile.displayName,
          username: profile.username,
          email: profile.email,
          ensName: profile.ensName,
        }
  const fromWallet =
    wallet === null
      ? {}
      : {
          profileName: wallet.profileName,
          referralCode: wallet.referralCode,
          ...walletFieldsOf(wallet),
        }
  return { ...emptyForm(), ...fromProfile, ...fromWallet }
}

const REQUIRED: Record<FormField, string> = {
  displayName: 'Informe o nome de exibição.',
  username: 'Informe o nome de usuário.',
  profileName: 'Informe o nome do perfil.',
  email: 'Informe o e-mail.',
  ensName: 'Informe o nome ENS.',
  referralCode: 'Informe o código de indicação.',
  note: '',
  network: 'Selecione uma rede.',
  address: 'Informe o endereço da carteira.',
  secondaryEnsOrAddress: '',
  walletType: 'Selecione o tipo de carteira.',
}

const INVALID: Record<FormField, string> = {
  displayName: 'Use de 2 a 50 caracteres.',
  username: 'Use de 3 a 30 caracteres: letras minúsculas, números, "_" ou ".".',
  profileName: 'Use de 2 a 50 caracteres.',
  email: 'Informe um e-mail válido.',
  ensName: 'Use um nome ENS válido, como nome.eth.',
  referralCode: 'Use de 4 a 20 caracteres: letras maiúsculas, números ou "-".',
  note: 'A observação aceita até 500 caracteres.',
  network: 'Selecione uma rede.',
  address: 'Endereço inválido para a rede selecionada.',
  secondaryEnsOrAddress: 'Informe um ENS (.eth) ou endereço válido.',
  walletType: 'Selecione o tipo de carteira.',
}

const isField = (key: string): key is FormField =>
  (FORM_FIELD_ORDER as readonly string[]).includes(key)

/** Aceita "carteira salva" (campos da carteira travados, não validados aqui) ou avulsa. */
export type WalletMode = { kind: 'saved' } | { kind: 'oneOff' }

export type FormValidation =
  | { ok: true; collector: Collector; oneOff?: WalletFields }
  | { ok: false; errors: FormErrors; first: FormField }

function normalized(values: CheckoutFormValues): Record<string, string> {
  const note = values.note.trim()
  return {
    displayName: values.displayName.trim(),
    username: values.username.trim(),
    profileName: values.profileName.trim(),
    email: values.email.trim().toLowerCase(),
    ensName: values.ensName.trim().toLowerCase(),
    referralCode: values.referralCode.trim().toUpperCase(),
    ...(note === '' ? {} : { note }),
  }
}

function addIssues(
  errors: FormErrors,
  issues: readonly { path: readonly PropertyKey[] }[],
  current: Record<string, string>,
): void {
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '')
    if (!isField(key) || errors[key] !== undefined) continue
    const isEmpty = (current[key] ?? '') === ''
    errors[key] = isEmpty && REQUIRED[key] !== '' ? REQUIRED[key] : INVALID[key]
  }
}

function validateOneOff(
  values: CheckoutFormValues,
  data: Record<string, string>,
  errors: FormErrors,
): WalletFields | undefined {
  const address = values.address.trim()
  const secondary = values.secondaryEnsOrAddress.trim()
  if (values.network === '') errors.network = REQUIRED.network
  if (values.walletType === '') errors.walletType = REQUIRED.walletType
  if (address === '') errors.address = REQUIRED.address
  if (
    values.network !== '' &&
    secondary !== '' &&
    !ENS_NAME_PATTERN.test(secondary) &&
    !isValidWalletAddress(values.network, secondary)
  ) {
    errors.secondaryEnsOrAddress = INVALID.secondaryEnsOrAddress
  }
  const parsed = WalletFieldsInputSchema.safeParse({
    displayName: data.displayName,
    nickname: 'Carteira avulsa',
    network: values.network,
    profileName: data.profileName,
    address,
    secondaryEnsOrAddress: secondary === '' ? null : secondary,
    walletType: values.walletType,
    referralCode: data.referralCode,
    email: data.email,
    ensName: data.ensName,
  })
  if (parsed.success) {
    return { ...parsed.data, secondaryEnsOrAddress: parsed.data.secondaryEnsOrAddress ?? null }
  }
  addIssues(errors, parsed.error.issues, { ...data, address })
  return undefined
}

/** Valida o formulário. Os campos da carteira só valem no modo `oneOff` (com carteira salva são travados). */
export function validateCheckoutForm(values: CheckoutFormValues, mode: WalletMode): FormValidation {
  const errors: FormErrors = {}
  const data = normalized(values)
  const collector = CollectorSchema.safeParse(data)
  if (!collector.success) addIssues(errors, collector.error.issues, data)
  const oneOff = mode.kind === 'oneOff' ? validateOneOff(values, data, errors) : undefined

  const first = FORM_FIELD_ORDER.find((field) => errors[field] !== undefined)
  if (first !== undefined || !collector.success) {
    return { ok: false, errors, first: first ?? 'displayName' }
  }
  return oneOff === undefined
    ? { ok: true, collector: collector.data }
    : { ok: true, collector: collector.data, oneOff }
}

const SERVER_MESSAGES: Partial<Record<string, string>> = {
  REFERRAL_CODE_INVALID: 'Código de indicação não reconhecido.',
}

/** Erros de campo do servidor (`collector.x`, `wallet.wallet.x`) → campos do formulário. */
export function mapServerFieldErrors(fieldErrors: FieldErrors | undefined): FormErrors {
  const errors: FormErrors = {}
  for (const [path, list] of Object.entries(fieldErrors ?? {})) {
    const field = path.split('.').at(-1) ?? ''
    const first = list[0]
    if (!isField(field) || first === undefined || errors[field] !== undefined) continue
    errors[field] = SERVER_MESSAGES[first.code] ?? INVALID[field]
  }
  return errors
}

export type { Network, WalletType }
