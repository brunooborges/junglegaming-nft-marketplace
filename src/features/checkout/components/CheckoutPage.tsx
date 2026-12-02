import { Link, Navigate } from '@tanstack/react-router'
import { ChevronLeftIcon } from 'lucide-react'
import { useEffect } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth'
import { useCheckout, type CheckoutController } from '../use-checkout'
import { fieldId } from '../labels'
import { CheckoutForm, SavedWallets, UseOtherWallet } from './CheckoutForm'
import { CheckoutSummary } from './CheckoutSummary'

/**
 * Pagamento (`/checkout`, rota privada). O `key` por usuário garante que um login diferente nunca
 * reaproveita o estado (e o rascunho) do anterior.
 */
export function CheckoutPage() {
  const { identity } = useAuth()
  if (identity === null) return null
  return <CheckoutView key={identity.userId} userId={identity.userId} />
}

function CheckoutView({ userId }: { userId: string }) {
  const checkout = useCheckout(userId)
  const { focusRequest } = checkout

  useEffect(() => {
    if (focusRequest !== null) document.getElementById(fieldId(focusRequest.field))?.focus()
  }, [focusRequest])

  if (checkout.status === 'error') return <LoadError onRetry={checkout.retryLoad} />
  if (checkout.status === 'loading') return <CheckoutSkeleton />

  const isEmpty = checkout.quote !== undefined && !checkout.hasLines
  const pending = checkout.pendingOrder
  // Recuperação: o carrinho só tem itens travados por um pedido em andamento → vai para esse pedido.
  if (isEmpty && pending !== undefined && checkout.stage === 'editing') {
    return <Navigate to="/orders/$orderId" params={{ orderId: pending.id }} replace />
  }

  return (
    <div className="container-page pt-[15px] pb-16 max-md:px-7 md:pt-[29px]">
      <title>Pagamento · Kurio</title>
      <MobileHeader />
      <nav aria-label="Você está em" className="mb-[25.5px] hidden text-[15px] font-bold md:block">
        <ol className="flex gap-[9px]">
          <li>
            <Link to="/" className="hover:underline">
              Início
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/" hash="catalogo" className="hover:underline">
              Mercado
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">Pagamento</li>
        </ol>
      </nav>
      <h1 className="sr-only">Pagamento</h1>

      {pending === undefined ? null : (
        <p className="mb-6 rounded-[5px] border border-primary px-4 py-3 text-body">
          Você tem um pedido em processamento.{' '}
          <Link
            to="/orders/$orderId"
            params={{ orderId: pending.id }}
            className="font-bold text-text-accent underline-offset-4 hover:underline"
          >
            Acompanhar pedido
          </Link>
        </p>
      )}

      {isEmpty ? (
        <EmptyCheckout />
      ) : (
        <div className="grid gap-10 md:grid-cols-[minmax(0,763px)_405px] md:justify-between">
          <FormColumn checkout={checkout} />
          <CheckoutSummary checkout={checkout} />
        </div>
      )}
    </div>
  )
}

function FormColumn({ checkout }: { checkout: CheckoutController }) {
  const errorCount = Object.keys(checkout.errors).length
  return (
    <section aria-labelledby="checkout-coletor" className="flex flex-col gap-2">
      <h2 id="checkout-coletor" className="text-[17px]/6 font-bold">
        Perfil do colecionador
      </h2>
      {errorCount > 0 ? (
        <p role="alert" className="text-body text-destructive">
          {errorCount === 1
            ? 'Há 1 campo para corrigir.'
            : `Há ${String(errorCount)} campos para corrigir.`}
        </p>
      ) : null}
      <SavedWallets
        wallets={checkout.wallets}
        selectedId={checkout.selectedWallet?.id ?? null}
        useOther={checkout.useOther}
        frozen={checkout.isFrozen}
        onSelect={checkout.selectWallet}
      />
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          checkout.confirm()
        }}
        aria-label="Dados do coletor e da carteira"
      >
        <CheckoutForm
          values={checkout.form}
          errors={checkout.errors}
          lockWallet={checkout.selectedWallet !== null}
          frozen={checkout.isFrozen}
          onChange={checkout.setField}
          walletToggle={
            checkout.wallets.length === 0 ? undefined : (
              <UseOtherWallet
                checked={checkout.useOther}
                frozen={checkout.isFrozen}
                onChange={checkout.setUseOther}
              />
            )
          }
        />
      </form>
    </section>
  )
}

function MobileHeader() {
  return (
    <div className="relative flex h-[70px] items-center justify-center md:hidden">
      <Link
        to="/cart"
        aria-label="Voltar ao carrinho"
        className="absolute left-0 inline-flex size-[34px] items-center justify-center rounded-full bg-surface-raised text-text-accent"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-5" />
      </Link>
      <p aria-hidden="true" className="text-[20px] font-bold">
        Pagamento com carteira
      </p>
    </div>
  )
}

function EmptyCheckout() {
  return (
    <section className="flex flex-col items-center gap-4 py-20 text-center">
      <h2 className="text-heading font-bold">Não há nada para pagar</h2>
      <p className="text-body text-text-secondary">Seu carrinho está vazio.</p>
      <Link to="/cart" className={buttonVariants()}>
        Ver carrinho
      </Link>
    </section>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" className="flex flex-col items-center gap-4 py-24 text-center">
      <h1 className="text-heading font-bold">Não foi possível carregar o pagamento</h1>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </section>
  )
}

function CheckoutSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando pagamento"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-10"
    >
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-[300px] w-full" />
    </div>
  )
}
