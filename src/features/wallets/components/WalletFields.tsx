import { ACCOUNT_CONTROL } from '@/components/forms/account-styles'
import { AccountField, AccountSelect, EnsInput } from '@/components/forms/account-fields'
import type { WalletErrors, WalletField, WalletFormValues } from '../form'
import { NETWORK_OPTIONS, WALLET_TYPE_OPTIONS, walletFieldId } from '../labels'

interface WalletFieldsProps {
  /** `primary` ou `secondary`: prefixo dos ids, único na página (os dois formulários coexistem). */
  idPrefix: string
  values: WalletFormValues
  errors: WalletErrors
  onChange: (field: WalletField, value: string) => void
}

/** Linhas de duas colunas, na ordem de leitura do Figma 9:1670. */
const TEXT_PROPS = { type: 'text', autoComplete: 'off' } as const

/**
 * Os dez campos da carteira (Figma 9:1670): rótulo visível, asterisco nos obrigatórios e erro ligado
 * por `aria-describedby`. A grade tem duas colunas (uma abaixo de md) com passo de 89 px.
 */
export function WalletFields({ idPrefix, values, errors, onChange }: WalletFieldsProps) {
  const id = (field: WalletField): string => walletFieldId(idPrefix, field)
  const text = (
    field: WalletField,
    label: string,
    extra?: { type?: string; autoComplete?: string },
  ) => (
    <AccountField id={id(field)} label={label} required error={errors[field]} gapClassName="gap-0">
      {(control) => (
        <input
          {...control}
          {...TEXT_PROPS}
          {...extra}
          value={values[field]}
          onChange={(event) => {
            onChange(field, event.target.value)
          }}
          className={ACCOUNT_CONTROL}
        />
      )}
    </AccountField>
  )

  return (
    <div className="grid gap-x-7 gap-y-[27px] md:grid-cols-2">
      {text('displayName', 'Nome de exibição', { autoComplete: 'name' })}
      {text('nickname', 'Apelido da carteira')}
      <AccountField
        id={id('network')}
        label="Rede"
        required
        error={errors.network}
        gapClassName="gap-0"
      >
        {(control) => (
          <AccountSelect
            {...control}
            value={values.network}
            placeholder="Selecione uma rede"
            options={NETWORK_OPTIONS}
            onValueChange={(value) => {
              onChange('network', value)
            }}
          />
        )}
      </AccountField>
      {text('profileName', 'Nome do perfil')}
      <AccountField
        id={id('address')}
        label="Endereço da carteira"
        required
        error={errors.address}
        gapClassName="gap-0"
      >
        {(control) => (
          <input
            {...control}
            {...TEXT_PROPS}
            value={values.address}
            placeholder="Endereço 0x da carteira"
            spellCheck={false}
            onChange={(event) => {
              onChange('address', event.target.value)
            }}
            className={ACCOUNT_CONTROL}
          />
        )}
      </AccountField>
      <AccountField
        id={id('secondaryEnsOrAddress')}
        label="ENS ou carteira secundária (opcional)"
        srOnlyLabel
        error={errors.secondaryEnsOrAddress}
        gapClassName="gap-0"
        className="md:pt-[22px]"
      >
        {(control) => (
          <input
            {...control}
            {...TEXT_PROPS}
            value={values.secondaryEnsOrAddress}
            placeholder="ENS ou carteira secundária (opcional)"
            spellCheck={false}
            onChange={(event) => {
              onChange('secondaryEnsOrAddress', event.target.value)
            }}
            className={ACCOUNT_CONTROL}
          />
        )}
      </AccountField>
      <AccountField
        id={id('walletType')}
        label="Tipo de carteira"
        required
        error={errors.walletType}
        gapClassName="gap-0"
      >
        {(control) => (
          <AccountSelect
            {...control}
            value={values.walletType}
            placeholder="Selecione uma carteira"
            options={WALLET_TYPE_OPTIONS}
            onValueChange={(value) => {
              onChange('walletType', value)
            }}
          />
        )}
      </AccountField>
      {text('referralCode', 'Código de indicação')}
      {text('email', 'E-mail', { type: 'email', autoComplete: 'email' })}
      <AccountField
        id={id('ensName')}
        label="Nome ENS"
        required
        error={errors.ensName}
        gapClassName="gap-0"
      >
        {(control) => (
          <EnsInput
            {...control}
            value={values.ensName}
            onValueChange={(value) => {
              onChange('ensName', value)
            }}
          />
        )}
      </AccountField>
    </div>
  )
}
