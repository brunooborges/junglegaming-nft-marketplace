import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { NETWORKS, WALLET_TYPES, type Network, type Wallet, type WalletType } from '@/contracts'
import { WALLET_FIELDS, type CheckoutFormValues, type FormErrors, type FormField } from '../form'
import { NETWORK_LABELS, WALLET_TYPE_LABELS, fieldId } from '../labels'

interface FieldSpec {
  label: string
  required: boolean
  placeholder?: string
  type?: 'text' | 'email'
  autoComplete?: string
  kind?: 'select-network' | 'select-wallet'
  /** O quadro do desktop não escreve o rótulo deste campo: fica invisível (o campo mantém o nome acessível). */
  hideLabelOnDesktop?: boolean
}

const FIELDS: Record<Exclude<FormField, 'note'>, FieldSpec> = {
  displayName: { label: 'Nome de exibição', required: true, autoComplete: 'name' },
  username: { label: 'Nome de usuário', required: true, autoComplete: 'username' },
  network: { label: 'Rede', required: true, kind: 'select-network' },
  profileName: { label: 'Nome do perfil', required: true },
  address: {
    label: 'Endereço da carteira',
    required: true,
    placeholder: 'Endereço 0x da carteira',
  },
  secondaryEnsOrAddress: {
    label: 'ENS ou carteira secundária',
    required: false,
    hideLabelOnDesktop: true,
    placeholder: 'ENS ou carteira secundária (opcional)',
  },
  walletType: { label: 'Tipo de carteira', required: true, kind: 'select-wallet' },
  referralCode: { label: 'Código de indicação', required: true },
  email: { label: 'E-mail', required: true, type: 'email', autoComplete: 'email' },
  ensName: { label: 'Nome ENS', required: true, placeholder: 'nome.eth' },
}

/** Linhas de duas colunas, na ordem de leitura do Figma. */
const ROWS: readonly (readonly [keyof typeof FIELDS, keyof typeof FIELDS])[] = [
  ['displayName', 'username'],
  ['network', 'profileName'],
  ['address', 'secondaryEnsOrAddress'],
  ['walletType', 'referralCode'],
  ['email', 'ensName'],
]

const CONTROL =
  'h-10 w-full min-w-0 rounded-[3px] border border-border bg-ink px-4 text-[14px] text-foreground placeholder:text-secondary focus-visible:border-primary aria-invalid:border-destructive read-only:text-text-secondary disabled:cursor-not-allowed disabled:text-text-secondary disabled:opacity-100'

interface CheckoutFormProps {
  values: CheckoutFormValues
  errors: FormErrors
  /** Campos da carteira cadastrada: travados (D4). */
  lockWallet: boolean
  /** Formulário congelado (tentativa enviada). */
  frozen: boolean
  onChange: (field: FormField, value: string) => void
  /** "Usar outra carteira?": fica entre os campos e a observação, como no quadro. */
  walletToggle?: ReactNode
}

/**
 * Dados do coletor e da carteira (Figma 11:2862): rótulo visível, asterisco nos obrigatórios, erro
 * ligado por `aria-describedby` e `aria-invalid`. Campos da carteira cadastrada ficam somente leitura.
 */
export function CheckoutForm({
  values,
  errors,
  lockWallet,
  frozen,
  onChange,
  walletToggle,
}: CheckoutFormProps) {
  const noteId = fieldId('note')
  const noteError = errors.note
  return (
    <fieldset disabled={frozen} className="contents">
      <div className="grid gap-x-[25px] gap-y-5 md:grid-cols-2 md:gap-y-[14px]">
        {ROWS.flat().map((field) => (
          <Field
            key={field}
            field={field}
            values={values}
            error={errors[field]}
            locked={lockWallet && WALLET_FIELDS.includes(field)}
            onChange={onChange}
          />
        ))}
      </div>
      {walletToggle === undefined ? null : <div className="mt-5">{walletToggle}</div>}
      <div className="mt-5 flex max-w-[350px] flex-col gap-2.5">
        <Label htmlFor={noteId} className="text-[15px] font-normal">
          Observação do colecionador (opcional)
        </Label>
        <textarea
          id={noteId}
          value={values.note}
          rows={6}
          onChange={(event) => {
            onChange('note', event.target.value)
          }}
          aria-invalid={noteError !== undefined}
          aria-describedby={noteError === undefined ? undefined : `${noteId}-erro`}
          className={cn(CONTROL, 'h-[151px] resize-none rounded-[3px] py-3')}
        />
        {noteError === undefined ? null : (
          <p id={`${noteId}-erro`} className="text-caption text-destructive">
            {noteError}
          </p>
        )}
      </div>
    </fieldset>
  )
}

interface FieldProps {
  field: keyof typeof FIELDS
  values: CheckoutFormValues
  error: string | undefined
  locked: boolean
  onChange: (field: FormField, value: string) => void
}

function Field({ field, values, error, locked, onChange }: FieldProps) {
  const spec = FIELDS[field]
  const id = fieldId(field)
  const errorId = `${id}-erro`
  const hintId = useId()
  const common = {
    id,
    'aria-invalid': error !== undefined,
    'aria-label': spec.hideLabelOnDesktop === true ? spec.label : undefined,
    'aria-describedby':
      [error === undefined ? null : errorId, locked ? hintId : null]
        .filter((entry): entry is string => entry !== null)
        .join(' ') || undefined,
  }
  let control: ReactNode
  if (spec.kind === 'select-network' || spec.kind === 'select-wallet') {
    const isNetwork = spec.kind === 'select-network'
    const options = isNetwork ? NETWORKS : WALLET_TYPES
    control = (
      <div className="relative">
        <select
          {...common}
          value={values[field]}
          disabled={locked}
          onChange={(event) => {
            onChange(field, event.target.value)
          }}
          className={cn(CONTROL, 'appearance-none pr-10')}
        >
          <option value="">{isNetwork ? 'Selecione uma rede' : 'Selecione uma carteira'}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {isNetwork
                ? NETWORK_LABELS[option as Network]
                : WALLET_TYPE_LABELS[option as WalletType]}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-text-secondary"
        />
      </div>
    )
  } else {
    control = (
      <input
        {...common}
        type={spec.type ?? 'text'}
        value={values[field]}
        readOnly={locked}
        placeholder={spec.placeholder}
        autoComplete={spec.autoComplete ?? 'off'}
        onChange={(event) => {
          onChange(field, event.target.value)
        }}
        className={CONTROL}
      />
    )
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Label
        htmlFor={id}
        className={cn(
          'text-[15px] font-normal',
          spec.hideLabelOnDesktop === true && 'md:invisible',
        )}
      >
        <span>
          {spec.label}
          {spec.required ? (
            <span aria-hidden="true" className="ml-0.5 text-destructive">
              *
            </span>
          ) : null}
        </span>
        {spec.required ? <span className="sr-only"> (obrigatório)</span> : null}
      </Label>
      {control}
      {locked ? (
        <span id={hintId} className="sr-only">
          Campo da carteira cadastrada, não editável.
        </span>
      ) : null}
      {error === undefined ? null : (
        <p id={errorId} className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

interface SavedWalletsProps {
  wallets: Wallet[]
  selectedId: string | null
  useOther: boolean
  frozen: boolean
  onSelect: (walletId: string) => void
}

const shortAddress = (address: string): string =>
  address.length > 14 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address

/**
 * Carteiras cadastradas como rádios (D4; "Carteira conectada" no mobile). Sem carteira cadastrada os
 * campos ficam editáveis e há só um aviso; com "Usar outra carteira?" marcado a lista some (D5).
 */
export function SavedWallets({
  wallets,
  selectedId,
  useOther,
  frozen,
  onSelect,
}: SavedWalletsProps) {
  if (wallets.length === 0) {
    return (
      <p className="text-body text-text-secondary">
        Você ainda não tem carteira cadastrada: informe os dados da carteira abaixo.
      </p>
    )
  }
  if (useOther) return null
  return (
    <fieldset disabled={frozen} className="flex flex-col gap-3">
      <legend className="mb-1 text-[15px] font-bold max-md:text-[17px]">
        <span className="md:hidden">Carteira conectada</span>
        <span className="max-md:hidden">Carteira cadastrada</span>
      </legend>
      {wallets.map((wallet) => (
        <label
          key={wallet.id}
          aria-label={`${wallet.nickname}, rede ${NETWORK_LABELS[wallet.network]}`}
          className={cn(
            'flex cursor-pointer items-center gap-4 rounded-[14px] border bg-surface-card px-5 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring max-md:min-h-[92px] max-md:rounded-[20px] max-md:py-4',
            selectedId === wallet.id ? 'border-primary' : 'border-transparent',
          )}
        >
          <input
            type="radio"
            name="saved-wallet"
            value={wallet.id}
            checked={selectedId === wallet.id}
            onChange={() => {
              onSelect(wallet.id)
            }}
            className="size-4 accent-primary"
          />
          <span className="flex min-w-0 flex-col">
            <span className="text-base font-bold max-md:text-[18px]">{wallet.nickname}</span>
            <span className="text-[13px] text-text-secondary">
              {shortAddress(wallet.address)} · Rede {NETWORK_LABELS[wallet.network]}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

interface UseOtherWalletProps {
  checked: boolean
  frozen: boolean
  onChange: (value: boolean) => void
}

/** "Usar outra carteira?" (D5): o anel do quadro é uma caixa de seleção redonda. */
export function UseOtherWallet({ checked, frozen, onChange }: UseOtherWalletProps) {
  const checkboxId = useId()
  return (
    <div className="flex items-center gap-3">
      <Checkbox
        id={checkboxId}
        checked={checked}
        disabled={frozen}
        onCheckedChange={(value) => {
          onChange(value === true)
        }}
        className="size-[14.5px] rounded-full border-[1.5px] border-primary bg-transparent data-checked:bg-primary [&_svg]:size-2.5"
      />
      <Label htmlFor={checkboxId} className="text-[15px] font-normal">
        Usar outra carteira?
      </Label>
    </div>
  )
}
