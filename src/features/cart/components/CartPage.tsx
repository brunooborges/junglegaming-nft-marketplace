import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { ChevronLeftIcon, XIcon } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { Cart, Quote } from '@/contracts'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { blockingIssues, canProceed, describeQuoteIssue } from '../quote-issues'
import { useCart, useCartOwner, useQuote } from '../hooks'
import { useCartActions } from '../use-cart-actions'
import { useCartNotices } from '../use-cart-notices'
import { CartRow, type CartLayout } from './CartRow'
import { CouponForm } from './CouponForm'
import { QuoteTotals } from './QuoteTotals'

const DESKTOP_QUERY = '(min-width: 48rem)'

/** Pendências bloqueantes da cotação que a linha ainda não explica (`itemId` nulo). */
function summaryIssues(quote: Quote | undefined): string[] {
  if (quote === undefined) return []
  return blockingIssues(quote)
    .filter((issue) => issue.itemId === null)
    .map(describeQuoteIssue)
}

interface CartPageProps {
  /** Seção abaixo do carrinho com itens (a rota monta "Colecionadores também viram"). */
  related?: ReactNode
}

/**
 * Carrinho (`/cart`): linhas editáveis, cupom e resumo vindo da cotação (QUOTE-1). Nada de total
 * calculado no cliente. Mudanças de preço/estoque vistas depois de um `nft.updated` aparecem num
 * aviso (`role="status"`, sempre montado) e na própria linha, e a cotação é refeita.
 */
export function CartPage({ related = null }: CartPageProps) {
  const owner = useCartOwner()
  const cartQuery = useCart()
  const cart = cartQuery.data
  const quoteState = useQuote(owner, cart, {})
  const actions = useCartActions()
  const { notices, dismiss } = useCartNotices(cart)
  const queryClient = useQueryClient()
  const [ownerScope, ownerId] = owner
  // Preço ou estoque mudou no servidor sem mudar a versão do carrinho (a key da cotação não muda):
  // a cotação precisa ser refeita (o redutor de tempo real faz o mesmo ao invalidar o carrinho).
  useEffect(() => {
    if (notices.length === 0) return
    void queryClient.invalidateQueries({ queryKey: [ownerScope, ownerId, 'quote'] })
  }, [notices, ownerScope, ownerId, queryClient])
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const layout: CartLayout = isDesktop ? 'desktop' : 'mobile'
  const [rowMessages, setRowMessages] = useState<Readonly<Record<string, string>>>({})

  function setRowMessage(itemId: string, message: string | undefined): void {
    setRowMessages((current) => {
      const others = Object.entries(current).filter(([id]) => id !== itemId)
      return Object.fromEntries(message === undefined ? others : [...others, [itemId, message]])
    })
  }

  async function run(
    itemId: string,
    action: () => ReturnType<typeof actions.remove>,
  ): Promise<void> {
    const result = await action()
    setRowMessage(itemId, result.ok ? undefined : result.message)
  }

  return (
    <div className="container-page pt-[15px] pb-12 max-md:px-7 max-md:pb-0 md:pt-[29px] md:pb-12">
      <title>Carrinho · Kurio</title>
      <MobileHeader />
      <nav aria-label="Você está em" className="mb-[3px] hidden text-[15px] font-bold md:block">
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
          <li aria-current="page">Carrinho</li>
        </ol>
      </nav>
      <h1 className="sr-only md:sr-only">Carrinho de NFTs</h1>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="false"
        data-testid="cart-notices"
        className={notices.length === 0 ? 'sr-only' : 'mb-4'}
      >
        {notices.length === 0 ? null : (
          <div className="flex items-start justify-between gap-3 rounded-[5px] border border-primary bg-surface-card px-4 py-3 text-body">
            <ul className="flex flex-col gap-1">
              {notices.map((notice) => (
                <li key={`${notice.itemId}:${notice.kind}`}>{notice.message}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dispensar avisos"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-text-secondary hover:text-text-accent"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </button>
          </div>
        )}
      </div>

      {cartQuery.isPending ? (
        <CartSkeleton />
      ) : cart === undefined ? (
        <LoadError onRetry={() => void cartQuery.refetch()} />
      ) : cart.items.length === 0 ? (
        <EmptyCart />
      ) : (
        <div className="grid gap-1 md:grid-cols-[minmax(0,782px)_332px] md:justify-between md:gap-6 md:gap-x-[86px]">
          <section aria-labelledby="itens-titulo">
            {layout === 'desktop' ? <ListHeader /> : null}
            <h2 id="itens-titulo" className="sr-only">
              Itens do carrinho
            </h2>
            <ul
              aria-label="Itens do carrinho"
              className={cn(
                'flex flex-col',
                layout === 'desktop' ? 'mt-3 gap-3' : 'mt-[3px] gap-5',
              )}
            >
              {cart.items.map((item) => (
                <CartRow
                  key={item.id}
                  item={item}
                  layout={layout}
                  lineTotal={
                    quoteState.quote?.lines.find((line) => line.itemId === item.id)?.lineTotal
                  }
                  isPending={actions.pendingItemId === item.id}
                  message={rowMessages[item.id]}
                  onQuantityChange={(quantity) => {
                    void run(item.id, () => actions.setQuantity(item.id, quantity))
                  }}
                  onRemove={() => {
                    void run(item.id, () => actions.remove(item.id))
                  }}
                />
              ))}
            </ul>
          </section>
          <Summary cart={cart} quoteState={quoteState} actions={actions} layout={layout} />
        </div>
      )}
      {cart !== undefined && cart.items.length > 0 ? related : null}
    </div>
  )
}

function MobileHeader() {
  return (
    <div className="relative flex h-[70px] items-center justify-center md:hidden">
      <Link
        to="/"
        aria-label="Voltar"
        className="absolute left-0 inline-flex size-[34px] items-center justify-center rounded-full bg-surface-raised text-text-accent"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-5" />
      </Link>
      <p aria-hidden="true" className="text-[20px] font-bold">
        Carrinho de NFTs
      </p>
    </div>
  )
}

function ListHeader() {
  return (
    <div
      aria-hidden="true"
      className="relative grid h-[33.5px] grid-cols-[311px_139px_135px_152px_45px] items-start text-base/6 font-bold after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-bottom after:scale-y-50 after:bg-border-soft"
    >
      <span>NFTs</span>
      <span>Preço</span>
      <span>Edições</span>
      <span>Total</span>
    </div>
  )
}

interface SummaryProps {
  cart: Cart
  quoteState: ReturnType<typeof useQuote>
  actions: ReturnType<typeof useCartActions>
  layout: CartLayout
}

function Summary({ cart, quoteState, actions, layout }: SummaryProps) {
  const { quote, isStale } = quoteState
  const proceed = canProceed(quote) && !isStale
  const issues = summaryIssues(quote)
  return (
    <aside
      aria-labelledby="resumo-titulo"
      className={cn(
        'flex flex-col gap-[18px] max-md:gap-0',
        layout === 'mobile' &&
          'sticky bottom-0 z-10 -mx-7 rounded-t-[40px] bg-surface-card px-6 pt-6 pb-9 shadow-[0_-8px_24px_rgba(0,0,0,0.25)]',
      )}
    >
      <h2
        id="resumo-titulo"
        className="relative mb-[3px] pb-[7px] text-[18px]/[26px] font-bold after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-bottom after:scale-y-50 after:bg-border-soft max-md:sr-only"
      >
        Resumo da carteira
      </h2>
      <CouponForm
        appliedCode={cart.couponCode}
        coupon={quote?.coupon ?? null}
        isPending={actions.isCouponPending}
        onApply={actions.applyCoupon}
        onRemove={actions.removeCoupon}
      />
      {quoteState.isError && quote === undefined ? (
        <div role="alert" className="flex flex-col gap-2 text-body">
          <p>Não foi possível calcular o resumo.</p>
          <Button variant="outline" size="sm" onClick={quoteState.refetch} className="self-start">
            Tentar novamente
          </Button>
        </div>
      ) : (
        <QuoteTotals quote={quote} isStale={isStale} className="mt-px max-md:mt-2.5" />
      )}
      {issues.length > 0 ? (
        <ul role="alert" className="flex flex-col gap-1 text-caption text-text-accent">
          {issues.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-col items-stretch gap-2.5 max-md:mt-[26.5px]">
        {proceed ? (
          <Link
            to="/checkout"
            className={cn(
              buttonVariants({ size: 'default' }),
              'h-10 rounded-[4px] font-bold max-md:h-[60px] max-md:rounded-full max-md:bg-linear-to-r max-md:from-primary max-md:to-[#b37643]',
            )}
          >
            Conectar e finalizar
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className={cn(
              buttonVariants({ size: 'default' }),
              'h-10 rounded-[4px] font-bold max-md:h-[60px] max-md:rounded-full max-md:bg-linear-to-r max-md:from-primary max-md:to-[#b37643]',
            )}
          >
            Conectar e finalizar
          </button>
        )}
        <Link
          to="/"
          className="text-center text-base text-text-accent hover:underline max-md:hidden"
        >
          Continuar explorando
        </Link>
      </div>
    </aside>
  )
}

function EmptyCart() {
  return (
    <section
      aria-labelledby="vazio-titulo"
      className="flex flex-col items-center gap-4 py-20 text-center"
    >
      <h2 id="vazio-titulo" className="text-heading font-bold">
        Seu carrinho está vazio
      </h2>
      <p className="text-body text-text-secondary">
        Explore o catálogo e adicione NFTs ao carrinho.
      </p>
      <Link to="/" hash="catalogo" className={cn(buttonVariants(), 'rounded-[4px] font-bold')}>
        Explorar NFTs
      </Link>
    </section>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" className="flex flex-col items-center gap-4 py-20 text-center">
      <h2 className="text-heading font-bold">Não foi possível carregar o carrinho</h2>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </section>
  )
}

function CartSkeleton() {
  return (
    <div role="status" aria-label="Carregando carrinho" className="flex flex-col gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton
          key={index}
          className="h-[70px] w-full rounded-[5px] max-md:h-[100px] max-md:rounded-[20px]"
        />
      ))}
    </div>
  )
}
