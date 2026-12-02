import { useId, useState, type SyntheticEvent } from 'react'
import type { QuoteCoupon } from '@/contracts'
import { format, parse } from '@/lib/money'
import type { ActionResult } from '../use-cart-actions'

interface CouponFormProps {
  /** Código aplicado no carrinho (`Cart.couponCode`). */
  appliedCode: string | null
  /** Situação do cupom na cotação: expirado ou abaixo do mínimo mostram aviso, não erro HTTP. */
  coupon: QuoteCoupon | null
  isPending: boolean
  onApply: (code: string) => Promise<ActionResult>
  onRemove: () => Promise<ActionResult>
}

function couponWarning(coupon: QuoteCoupon | null): string | null {
  if (coupon === null) return null
  if (coupon.status === 'expired')
    return `O cupom ${coupon.code} expirou e não está sendo aplicado.`
  if (coupon.status === 'min_subtotal_not_met') {
    return `O cupom ${coupon.code} exige um subtotal maior e não está sendo aplicado.`
  }
  return null
}

/** Descrição curta do benefício (do contrato: `kind` e `value`; `percent` = %, `fixed` = ETH). */
function describeBenefit(coupon: QuoteCoupon): string {
  return coupon.kind === 'percent'
    ? `${coupon.value}% de desconto`
    : `${format(parse(coupon.value))} ETH de desconto`
}

/**
 * Campo do código promocional (Figma: rótulo, campo com borda primária e botão "Aplicar"). Com um
 * cupom aplicado vira "KURIO10 aplicado" + "Remover cupom". A falha do servidor (inválido,
 * expirado, abaixo do mínimo) fica ligada ao campo por `aria-describedby` e é um `role="alert"`.
 */
export function CouponForm({ appliedCode, coupon, isPending, onApply, onRemove }: CouponFormProps) {
  const inputId = useId()
  const errorId = `${inputId}-erro`
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const warning = couponWarning(coupon)

  async function submit(event: SyntheticEvent): Promise<void> {
    event.preventDefault()
    const value = code.trim()
    if (value === '') {
      setError('Digite o código promocional.')
      return
    }
    const result = await onApply(value)
    if (result.ok) {
      setCode('')
      setError(null)
    } else {
      setError(result.message)
    }
  }

  async function remove(): Promise<void> {
    const result = await onRemove()
    setError(result.ok ? null : result.message)
  }

  return (
    <div className="flex flex-col gap-2">
      {appliedCode === null ? (
        <label htmlFor={inputId} className="text-body font-bold">
          Código promocional
        </label>
      ) : (
        <span className="text-body font-bold">Código promocional</span>
      )}
      {appliedCode === null ? (
        <form
          noValidate
          onSubmit={(event) => {
            void submit(event)
          }}
          className="flex h-10 overflow-hidden rounded-[4px] border border-primary bg-ink max-md:h-[50px] max-md:rounded-full"
        >
          <input
            id={inputId}
            value={code}
            onChange={(event) => {
              setCode(event.target.value)
            }}
            placeholder="Digite o código promocional..."
            autoComplete="off"
            autoCapitalize="characters"
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : errorId}
            className="min-w-0 flex-1 bg-transparent px-4 text-caption text-foreground placeholder:text-secondary focus-visible:outline-offset-[-2px]"
          />
          <button
            type="submit"
            disabled={isPending}
            className="w-[101px] shrink-0 bg-primary text-[15px] font-bold text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-wait disabled:opacity-60 max-md:w-[98px] max-md:rounded-full"
          >
            {isPending ? 'Aplicando…' : 'Aplicar'}
          </button>
        </form>
      ) : (
        <div className="flex min-h-10 items-center justify-between gap-3 rounded-[4px] border border-primary px-4 py-2">
          <p className="text-body">
            <strong className="font-bold">{appliedCode}</strong> aplicado
            {coupon?.status === 'applied' ? (
              <span className="text-text-secondary"> · {describeBenefit(coupon)}</span>
            ) : null}
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              void remove()
            }}
            className="text-body font-bold text-text-accent underline-offset-4 hover:underline disabled:opacity-60"
          >
            Remover cupom
          </button>
        </div>
      )}
      {error === null ? null : (
        <p id={errorId} role="alert" className="text-caption text-destructive">
          {error}
        </p>
      )}
      {warning === null ? null : <p className="text-caption text-text-accent">{warning}</p>}
    </div>
  )
}
