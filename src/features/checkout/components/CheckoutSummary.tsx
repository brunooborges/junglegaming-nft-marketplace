import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { WALLET_TYPES, type Quote, type WalletType } from '@/contracts'
import { QuoteTotals } from '@/features/cart'
import { formatPrice } from '@/features/catalog'
import type { CheckoutController, Notice } from '../use-checkout'
import { WALLET_TYPE_LABELS } from '../labels'

const NOTICE_TEXT: Record<'wallet-rejected' | 'failed' | 'invalid', string> = {
  'wallet-rejected':
    'A conexão com a carteira foi recusada. Nada foi cobrado: tente conectar novamente.',
  failed:
    'Não foi possível concluir o envio agora. Seu carrinho está intacto e nada foi duplicado: tente novamente.',
  invalid: 'Alguns dados foram recusados pelo servidor. Corrija os campos indicados.',
}

const QUOTE_CHANGED_TEXT = {
  stale: 'Os valores mudaram desde que você os viu. Confira o resumo e confirme de novo.',
  expired: 'A cotação expirou. Atualizamos os valores: confira e confirme de novo.',
  params: 'A carteira ou a rede mudou. Atualizamos os valores: confira e confirme de novo.',
  'key-reused': 'Os dados do pedido mudaram. Atualizamos os valores: confira e confirme de novo.',
} as const

function noticeText(notice: Notice): { text: string; items: string[] } {
  switch (notice.kind) {
    case 'quote-changed':
      return { text: QUOTE_CHANGED_TEXT[notice.reason], items: [] }
    case 'blocked':
      return {
        text:
          notice.messages.length > 0
            ? 'Não foi possível comprar agora:'
            : 'A rede da carteira não coincide com a rede dos NFTs.',
        items: notice.messages,
      }
    default:
      return { text: NOTICE_TEXT[notice.kind], items: [] }
  }
}

interface CheckoutSummaryProps {
  checkout: CheckoutController
}

function Lines({ quote }: { quote: Quote }) {
  return (
    <ul aria-label="Seus NFTs" className="flex flex-col gap-3">
      {quote.lines.map((line) => (
        <li
          key={line.itemId}
          className="grid h-[70px] grid-cols-[70px_minmax(0,1fr)_auto_auto] items-center gap-x-3 overflow-hidden rounded-[5px] bg-surface-card pr-4"
        >
          <img
            src={line.image.src}
            alt=""
            width={line.image.width}
            height={line.image.height}
            className="size-[70px] object-cover"
          />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-bold">{line.name}</span>
            <span className="text-[13px] text-secondary">Edição: {line.editionLabel}</span>
          </span>
          <span className="text-[13px] text-text-secondary">(x {line.quantity})</span>
          <span className="text-[16px] font-bold text-text-accent">
            {formatPrice(line.lineTotal)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function buttonLabel(checkout: CheckoutController): string {
  if (checkout.stage === 'connecting') return 'Conectando carteira…'
  if (checkout.stage === 'submitting') return 'Enviando pedido…'
  if (checkout.stage === 'resuming') return 'Retomando pedido…'
  if (checkout.isFrozen) return 'Tentar novamente'
  if (checkout.connection === 'disconnected') return 'Reconectar e confirmar compra'
  if (checkout.notice?.kind === 'wallet-rejected') return 'Tentar conectar novamente'
  return 'Confirmar compra'
}

/**
 * Coluna direita do checkout (Figma "Seus NFTs", totais, "Carteira e rede", "Confirmar compra"): tudo vem
 * da cotação do servidor. Mudança de conteúdo da cotação exige "Aceitar novos valores". O botão não
 * envia em dobro: fica desabilitado durante o envio e a chave de idempotência é a mesma em reenvios.
 */
export function CheckoutSummary({ checkout }: CheckoutSummaryProps) {
  const { quote, notice } = checkout
  const busy = checkout.stage !== 'editing'
  const canRetry = checkout.isFrozen && !busy
  const disabled = busy || (!checkout.canConfirm && !canRetry)
  const noticeContent = notice === null ? null : noticeText(notice)
  const lockProvider = checkout.selectedWallet !== null || checkout.isFrozen

  return (
    <aside aria-labelledby="checkout-resumo" className="flex flex-col gap-3">
      <div>
        <h2 id="checkout-resumo" className="text-[17px] font-bold">
          Seus NFTs
        </h2>
        <div
          aria-hidden="true"
          className="relative mt-[2.5px] flex justify-between pb-[9px] text-[15px] font-bold after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-bottom after:scale-y-50 after:bg-border-soft"
        >
          <span>NFTs</span>
          <span>Subtotal</span>
        </div>
      </div>

      {quote === undefined ? (
        checkout.quoteFailed ? (
          <p role="alert" className="text-body">
            Não foi possível calcular o resumo. Tente novamente em instantes.
          </p>
        ) : (
          <div role="status" aria-label="Calculando resumo" className="flex flex-col gap-3">
            <Skeleton className="h-[70px] w-full rounded-[5px]" />
            <Skeleton className="h-[70px] w-full rounded-[5px]" />
          </div>
        )
      ) : (
        <Lines quote={quote} />
      )}

      <p className="-mt-[1.5px] -mb-[11px] text-center text-[15px]">
        Tem um código promocional?{' '}
        <Link to="/cart" className="text-text-accent underline-offset-4 hover:underline">
          Aplique aqui
        </Link>
      </p>

      <QuoteTotals quote={quote} isStale={checkout.isQuoteStale} ruledTotal />

      <fieldset className="-mt-2.5 flex flex-col gap-4" disabled={lockProvider}>
        <legend className="mb-[15px] w-full text-center text-[17px] font-bold">
          Carteira e rede
        </legend>
        {WALLET_TYPES.map((type) => (
          <ProviderOption key={type} type={type} checkout={checkout} />
        ))}
      </fieldset>

      {checkout.changes.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-[5px] border border-primary p-4 text-body"
        >
          <p className="font-bold">Os valores da compra mudaram</p>
          <ul className="list-disc pl-5">
            {checkout.changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={checkout.acceptChanges}
          >
            Aceitar novos valores
          </Button>
        </div>
      ) : null}

      {checkout.connection === 'disconnected' ? (
        <p role="alert" className="text-body text-text-accent">
          Carteira desconectada. Reconecte para continuar.
        </p>
      ) : null}

      {checkout.blockers.length > 0 ? (
        <ul role="alert" className="flex flex-col gap-1 text-body text-text-accent">
          {checkout.blockers.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}

      {noticeContent === null ? null : (
        <div role="alert" className="flex flex-col gap-1 text-body text-text-accent">
          <p>{noticeContent.text}</p>
          {noticeContent.items.length > 0 ? (
            <ul className="list-disc pl-5">
              {noticeContent.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {checkout.stage === 'connecting' ? 'Conectando carteira.' : null}
        {checkout.stage === 'submitting' ? 'Enviando pedido.' : null}
        {checkout.stage === 'resuming' ? 'Retomando pedido.' : null}
      </p>

      <button
        type="button"
        disabled={disabled}
        aria-busy={busy}
        onClick={canRetry ? checkout.retry : checkout.confirm}
        className={cn(
          'mt-3 h-[45px] w-full rounded-[4px] bg-primary text-base font-bold text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50 max-md:h-[60px] max-md:rounded-full',
        )}
      >
        {buttonLabel(checkout)}
      </button>
    </aside>
  )
}

function ProviderOption({ type, checkout }: { type: WalletType; checkout: CheckoutController }) {
  const checked = checkout.form.walletType === type
  return (
    <label
      className={cn(
        'flex h-[45px] cursor-pointer items-center gap-4 rounded-[4px] border bg-ink px-4 has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring max-md:h-[65px] max-md:rounded-2xl max-md:border-0 max-md:bg-surface-card max-md:px-3.5',
        checked ? 'border-primary' : 'border-border',
      )}
    >
      <span
        aria-hidden="true"
        className="order-1 grid size-10 shrink-0 place-items-center rounded-full border border-[#3f2319] bg-surface-raised text-[14px] font-bold text-text-accent md:hidden"
      >
        {WALLET_TYPE_LABELS[type].charAt(0)}
      </span>
      <input
        type="radio"
        name="provider"
        value={type}
        checked={checked}
        onChange={() => {
          checkout.setField('walletType', type)
        }}
        className="size-4 accent-primary max-md:order-3"
      />
      <span className="text-[15px] max-md:order-2 max-md:flex-1 max-md:text-[16px]">
        {WALLET_TYPE_LABELS[type]}
      </span>
    </label>
  )
}
