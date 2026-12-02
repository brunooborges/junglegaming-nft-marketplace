import { Link, useNavigate } from '@tanstack/react-router'
import { LoaderCircleIcon } from 'lucide-react'
import { useId } from 'react'
import { NotFound } from '@/components/feedback/NotFound'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import type { DeclineReason, Order } from '@/contracts'
import { useAuth } from '@/features/auth'
import { formatPrice } from '@/features/catalog'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { isApiError } from '@/lib/http/api-error'
import { useRealtimeStatus } from '@/realtime'
import { useOrder } from '../hooks'
import { Receipt } from './Receipt'

const DESKTOP_QUERY = '(min-width: 48rem)'

const DECLINE_REASONS: Record<DeclineReason, string> = {
  insufficient_funds: 'Saldo insuficiente na carteira.',
  signature_rejected: 'A assinatura da transação foi rejeitada.',
  risk_declined: 'O pedido foi reprovado pela análise de risco.',
}

interface OrderPageProps {
  orderId: string
}

/**
 * `/orders/$orderId` (dono apenas). `confirmed` → recibo do snapshot (modal no desktop, página no
 * mobile); `pending` → status "Aguardando confirmação" (sobrevive a refresh e reconexão); `declined` →
 * motivo e volta ao carrinho preservado. Outro usuário (403) não vê dado do pedido; id inexistente → 404.
 */
export function OrderPage({ orderId }: OrderPageProps) {
  const { identity } = useAuth()
  const userId = identity?.userId ?? ''
  const query = useOrder(userId, orderId)

  if (query.isPending) return <OrderSkeleton />
  if (query.data === undefined) {
    const error = query.error
    if (isApiError(error) && error.status === 404) return <NotFound />
    if (isApiError(error) && error.status === 403) return <Forbidden />
    return <LoadError onRetry={() => void query.refetch()} />
  }
  const order = query.data
  if (order.status === 'confirmed') return <ReceiptView order={order} />
  return order.status === 'pending' ? <PendingView order={order} /> : <DeclinedView order={order} />
}

function ReceiptView({ order }: { order: Order }) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const navigate = useNavigate()
  const titleId = useId()
  if (!isDesktop) {
    return (
      <section aria-labelledby={titleId} className="mx-auto w-full max-w-[560px] bg-surface-card">
        <title>Pedido confirmado · Kurio</title>
        <Receipt order={order} variant="page" titleId={titleId} />
      </section>
    )
  }
  return (
    <>
      <title>Pedido confirmado · Kurio</title>
      <div className="min-h-[60dvh]" />
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) void navigate({ to: '/', replace: true })
        }}
      >
        <DialogContent
          aria-labelledby={titleId}
          showCloseButton
          className="top-[166px] max-h-[calc(100dvh-80px)] w-[578px] max-w-[578px] translate-y-0 gap-0 overflow-y-auto rounded-none border-0 bg-surface-card p-0 sm:max-w-[578px]"
          overlayClassName="bg-ink"
        >
          <DialogDescription className="sr-only">Recibo do seu pedido.</DialogDescription>
          <DialogTitle className="sr-only">Pedido confirmado</DialogTitle>
          <Receipt order={order} variant="modal" titleId={titleId} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function PendingView({ order }: { order: Order }) {
  const realtime = useRealtimeStatus()
  return (
    <section
      aria-labelledby="pedido-titulo"
      className="mx-auto flex w-full max-w-[560px] flex-col gap-5 px-4 py-16"
    >
      <title>Aguardando confirmação · Kurio</title>
      <h1 id="pedido-titulo" className="text-heading font-bold">
        Aguardando confirmação
      </h1>
      <div role="status" className="flex items-center gap-3 text-body">
        <LoaderCircleIcon
          aria-hidden="true"
          className="size-5 animate-spin text-primary motion-reduce:animate-none"
        />
        <p>
          Estamos confirmando sua compra na rede. Esta página atualiza sozinha; você pode
          recarregá-la sem perder o pedido.
        </p>
      </div>
      {realtime === 'connected' ? null : (
        <p className="text-caption text-text-secondary">
          Sem conexão em tempo real: consultando o pedido a cada 3 segundos.
        </p>
      )}
      <OrderSummary order={order} />
    </section>
  )
}

function DeclinedView({ order }: { order: Order }) {
  const reason =
    order.declineReason === null
      ? 'O pagamento não foi concluído.'
      : DECLINE_REASONS[order.declineReason]
  return (
    <section
      aria-labelledby="pedido-titulo"
      className="mx-auto flex w-full max-w-[560px] flex-col gap-5 px-4 py-16"
    >
      <title>Pedido recusado · Kurio</title>
      <h1 id="pedido-titulo" className="text-heading font-bold">
        Pedido recusado
      </h1>
      <p role="alert" className="text-body text-destructive">
        {reason} Nenhum valor foi cobrado e seu carrinho foi mantido.
      </p>
      <OrderSummary order={order} />
      <div className="flex flex-wrap gap-3">
        <Link to="/cart" className={buttonVariants({ variant: 'default' })}>
          Voltar ao carrinho
        </Link>
        <Link to="/checkout" className={buttonVariants({ variant: 'outline' })}>
          Tentar novamente
        </Link>
      </div>
    </section>
  )
}

function OrderSummary({ order }: { order: Order }) {
  return (
    <div className="flex flex-col gap-3 rounded-[5px] bg-surface-card p-4 text-body">
      <ul aria-label="Itens do pedido" className="flex flex-col gap-2">
        {order.items.map((item) => (
          <li key={item.cartItemId} className="flex justify-between gap-3">
            <span>
              {item.name} · Edição {item.editionLabel} (x {item.quantity})
            </span>
            <span className="font-bold text-text-accent">{formatPrice(item.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between gap-3 border-t border-border pt-3 font-bold">
        <span>Total</span>
        <span className="text-text-accent">{formatPrice(order.total)}</span>
      </p>
    </div>
  )
}

function Forbidden() {
  return (
    <section
      role="alert"
      className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center"
    >
      <title>Sem permissão · Kurio</title>
      <h1 className="text-heading font-bold">Você não tem permissão para ver este pedido</h1>
      <Link to="/" className={buttonVariants()}>
        Início
      </Link>
    </section>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section
      role="alert"
      className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center"
    >
      <h1 className="text-heading font-bold">Não foi possível carregar o pedido</h1>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </section>
  )
}

function OrderSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando pedido"
      className="mx-auto flex max-w-[560px] flex-col gap-4 px-4 py-16"
    >
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
