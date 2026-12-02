import { ACCOUNT_ERROR, focusById } from '@/components/forms/account-styles'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { CreateWalletRequest, UpdateWalletRequest, Wallet, WalletRole } from '@/contracts'
import {
  changedWalletFields,
  emptyWalletValues,
  validateWallet,
  walletToValues,
  type WalletErrors,
  type WalletField,
  type WalletFormValues,
} from '../form'
import type { WalletActionResult, WalletActions } from '../use-wallet-actions'
import { walletFieldId } from '../labels'
import { WalletFields } from './WalletFields'

interface WalletSectionProps {
  walletRole: WalletRole
  /** Carteira salva neste papel; `undefined` = ainda não cadastrada. */
  wallet: Wallet | undefined
  /** A secundária só existe depois da principal (`PRIMARY_WALLET_REQUIRED`). */
  primaryExists: boolean
  actions: WalletActions
}

const COPY: Record<WalletRole, { title: string; saved: string }> = {
  primary: { title: 'Carteira principal', saved: 'Carteira principal salva.' },
  secondary: { title: 'Carteira secundária', saved: 'Carteira secundária salva.' },
}

const SUBMIT = 'h-10 w-[131px] rounded-[3px] px-0 text-[14px] font-bold'
const LINK_BUTTON =
  'rounded-sm text-[15px]/[22px] font-bold text-text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60 disabled:no-underline'

/** Pedido de criação ou de atualização, conforme a carteira já exista e o espelhamento escolhido. */
function buildRequest(
  role: WalletRole,
  wallet: Wallet | undefined,
  mirror: boolean,
  values: WalletFormValues,
):
  | { kind: 'none' }
  | { kind: 'invalid'; errors: WalletErrors; first: WalletField }
  | { kind: 'create'; body: CreateWalletRequest }
  | { kind: 'update'; walletId: string; body: UpdateWalletRequest } {
  if (mirror) {
    if (wallet === undefined) {
      return { kind: 'create', body: { role: 'secondary', sameAsPrimary: true } }
    }
    if (wallet.sameAsPrimary) return { kind: 'none' }
    return { kind: 'update', walletId: wallet.id, body: { sameAsPrimary: true } }
  }
  const check = validateWallet(values)
  if (!check.ok) return { kind: 'invalid', errors: check.errors, first: check.first }
  if (wallet === undefined) return { kind: 'create', body: { role, ...check.data } }
  // Desfazer o espelhamento exige todos os campos; fora disso só o que mudou.
  if (wallet.sameAsPrimary) {
    return { kind: 'update', walletId: wallet.id, body: { sameAsPrimary: false, ...check.data } }
  }
  const changes = changedWalletFields(wallet, check.data)
  if (Object.keys(changes).length === 0) return { kind: 'none' }
  return { kind: 'update', walletId: wallet.id, body: changes }
}

/**
 * Uma das duas carteiras (Figma 9:1670): título, formulário com os campos e "Salvar carteira". A
 * principal sempre mostra o formulário (vazio até ser cadastrada); a secundária começa vazia, abre o
 * formulário em "Adicionar" ou espelha a principal em "Igual à carteira principal". Salvar cria
 * (POST) quando o papel está livre e atualiza (PATCH) quando já existe: nunca há duas principais.
 */
export function WalletSection({
  walletRole: role,
  wallet,
  primaryExists,
  actions,
}: WalletSectionProps) {
  const idPrefix = `wallet-${role}`
  const titleId = useId()
  const mirrorId = useId()
  const isSecondary = role === 'secondary'
  const [values, setValues] = useState<WalletFormValues>(() =>
    wallet === undefined ? emptyWalletValues() : walletToValues(wallet),
  )
  const [mirror, setMirror] = useState(wallet?.sameAsPrimary ?? false)
  const [adding, setAdding] = useState(false)
  const [errors, setErrors] = useState<WalletErrors>({})
  const [formError, setFormError] = useState<string | undefined>()
  const [focusRequest, setFocusRequest] = useState<{ field: WalletField; n: number } | null>(null)
  const busy = actions.isPending
  const blocked = isSecondary && !primaryExists
  const showForm = !mirror && (!isSecondary || wallet !== undefined || adding)

  useEffect(() => {
    if (focusRequest !== null) focusById(walletFieldId(idPrefix, focusRequest.field))
  }, [focusRequest, idPrefix])

  function requestFocus(field: WalletField): void {
    setFocusRequest((current) => ({ field, n: (current?.n ?? 0) + 1 }))
  }

  function setField(field: WalletField, value: string): void {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function toggleMirror(next: boolean): void {
    setMirror(next)
    setErrors({})
    setFormError(undefined)
    // Desfazer o espelhamento parte dos dados que a leitura espelhou da principal.
    if (!next && wallet !== undefined) setValues(walletToValues(wallet))
  }

  function applyResult(result: WalletActionResult): void {
    if (!result.ok) {
      setErrors(result.errors.fields)
      setFormError(result.errors.form)
      const first = Object.keys(result.errors.fields)[0] as WalletField | undefined
      if (first !== undefined) requestFocus(first)
      return
    }
    setErrors({})
    setFormError(undefined)
    setAdding(false)
    const saved = result.wallets.items.find((item) => item.role === role)
    if (saved !== undefined) {
      setValues(walletToValues(saved))
      setMirror(saved.sameAsPrimary)
    }
  }

  async function handleSubmit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setFormError(undefined)
    const request = buildRequest(role, wallet, mirror, values)
    if (request.kind === 'invalid') {
      setErrors(request.errors)
      requestFocus(request.first)
      return
    }
    if (request.kind === 'none') {
      toast.info('Nenhuma alteração para salvar.')
      return
    }
    setErrors({})
    applyResult(
      request.kind === 'create'
        ? await actions.create(request.body, COPY[role].saved)
        : await actions.update(request.walletId, request.body, COPY[role].saved),
    )
  }

  const emptyText = blocked
    ? 'Cadastre a carteira principal primeiro.'
    : 'Você ainda não adicionou uma carteira secundária.'

  return (
    <section aria-labelledby={titleId} className="flex flex-col">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h2 id={titleId} className="h-5 text-[16px]/5 font-bold">
            {COPY[role].title}
          </h2>
          {isSecondary ? null : (
            <p className="mt-0.5 text-[14px]/[22px] text-text-secondary">
              Estas carteiras ficam disponíveis no pagamento e para receber NFTs comprados.
            </p>
          )}
        </div>
        {isSecondary ? (
          <div className="flex items-center gap-3 pr-1.5">
            <label
              htmlFor={mirrorId}
              className="flex cursor-pointer items-center gap-2.5 text-[14px]/[22px]"
            >
              <input
                id={mirrorId}
                type="checkbox"
                checked={mirror}
                disabled={blocked || busy}
                onChange={(event) => {
                  toggleMirror(event.target.checked)
                }}
                className="size-4 shrink-0 appearance-none rounded-full border border-primary bg-transparent checked:bg-primary checked:shadow-[inset_0_0_0_3px_var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-60"
              />
              Igual à carteira principal
            </label>
            {wallet === undefined && !adding && !mirror ? (
              <button
                type="button"
                disabled={blocked || busy}
                className={LINK_BUTTON}
                onClick={() => {
                  setAdding(true)
                }}
              >
                Adicionar
              </button>
            ) : null}
          </div>
        ) : wallet === undefined ? (
          <button
            type="button"
            className={LINK_BUTTON}
            onClick={() => {
              focusById(walletFieldId(idPrefix, 'displayName'))
            }}
          >
            Adicionar
          </button>
        ) : null}
      </header>

      {showForm || mirror ? (
        <form
          noValidate
          aria-labelledby={titleId}
          aria-busy={busy}
          onSubmit={(event) => {
            void handleSubmit(event)
          }}
          className="mt-[31px] flex flex-col gap-[30px]"
        >
          {mirror ? (
            <p className="text-[14px]/[22px] text-text-secondary">
              A carteira secundária usa os mesmos dados da carteira principal.
            </p>
          ) : (
            <WalletFields idPrefix={idPrefix} values={values} errors={errors} onChange={setField} />
          )}
          <div className="flex flex-col items-start gap-3">
            {formError === undefined ? null : (
              <p role="alert" className={ACCOUNT_ERROR}>
                {formError}
              </p>
            )}
            <Button type="submit" disabled={busy} className={SUBMIT}>
              Salvar carteira
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-[3px] text-[14px]/[22px] text-text-secondary">{emptyText}</p>
      )}
    </section>
  )
}
