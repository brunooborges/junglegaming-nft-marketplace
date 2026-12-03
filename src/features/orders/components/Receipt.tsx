import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { PackageCheckIcon } from 'lucide-react'
import type { Order } from '@/contracts'
import { formatPrice } from '@/features/catalog'
import { NETWORK_LABELS, WALLET_TYPE_LABELS } from '@/lib/labels'
import { formatReceiptDate, shortHash } from '../receipt-format'

interface ReceiptProps {
  order: Order

  variant: 'modal' | 'page'
  titleId: string
}

export function Receipt({ order, variant, titleId }: ReceiptProps) {
  const receipt = order.receipt
  if (receipt === null) return <ReceiptUnavailable titleId={titleId} />
  const isModal = variant === 'modal'
  return (
    <div className="flex flex-col">
      <header className="flex flex-col items-center gap-3 px-6 pt-[22px] pb-[18px]">
        <PackageCheckIcon aria-hidden="true" className="size-20 text-primary" strokeWidth={1} />
        <h1 id={titleId} className="text-center text-base/6 font-bold text-text-secondary">
          Seus NFTs agora estão na sua carteira
        </h1>
      </header>

      <dl
        className={cn(
          'grid grid-cols-2 gap-x-4 gap-y-3 border-y border-primary/40 px-6 py-3 text-[13px] text-text-secondary',
          isModal
            ? 'md:flex md:justify-between md:gap-0 md:px-5 md:py-[11px] md:text-[14px]/[22px]'
            : '',
        )}
      >
        <MetaCell label="ID da transação">
          <span title={receipt.txHash}>{shortHash(receipt.txHash)}</span>
        </MetaCell>
        <MetaCell label="Data">{formatReceiptDate(receipt.confirmedAt)}</MetaCell>
        <MetaCell label="Total">{formatPrice(order.total)}</MetaCell>
        <MetaCell label="Carteira">{WALLET_TYPE_LABELS[order.wallet.walletType]}</MetaCell>
      </dl>

      <section aria-labelledby={`${titleId}-detalhes`} className="px-6 pt-5 pb-2 md:px-[44px]">
        <h2 id={`${titleId}-detalhes`} className="text-[13px] font-bold">
          Detalhes da transação
        </h2>
        <table className="mt-3 w-full text-left">
          <thead>
            <tr className="border-b border-primary/50 text-[13px]">
              <th scope="col" className="pb-2 font-bold">
                NFTs
              </th>
              <th scope="col" className="pb-2 text-center font-bold">
                Edições
              </th>
              <th scope="col" className="pb-2 text-right font-bold">
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.cartItemId}>
                <td className="py-1.5 pr-2">
                  <div className="flex items-center gap-3">
                    <img
                      src={item.image.src}
                      alt=""
                      width={item.image.width}
                      height={item.image.height}
                      className="size-[70px] shrink-0 rounded-[5px] object-cover"
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="text-base font-bold">{item.name}</span>
                      <span className="text-[14px] text-secondary">
                        Edição: {item.editionLabel}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="py-1.5 text-center text-[14px] text-text-secondary">
                  (x {item.quantity})
                </td>
                <td className="py-1.5 text-right text-[18px] font-bold text-text-accent">
                  {formatPrice(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-2 flex flex-col gap-1 border-b border-primary/50 pb-3 text-[14px]">
          {order.coupon === null ? null : (
            <div className="flex justify-between gap-4">
              <dt>Desconto ({order.coupon.code})</dt>
              <dd>(-) {formatPrice(order.discount)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt>Taxa de rede</dt>
            <dd>{formatPrice(order.networkFee)}</dd>
          </div>
          <div className="flex justify-between gap-4 font-bold">
            <dt>Total</dt>
            <dd className="text-text-accent">{formatPrice(order.total)}</dd>
          </div>
        </dl>

        <p className="mt-3 text-center text-[13px] text-text-secondary">
          Transação confirmada na {NETWORK_LABELS[order.network]}. A propriedade foi transferida
          para sua carteira conectada e registrada na rede.
        </p>
        <p className="mt-2 text-center text-[12px] break-all text-secondary">
          Hash da transação: <span data-testid="tx-hash">{receipt.txHash}</span>
        </p>
        <div className="flex justify-center py-5">
          <Link
            to="/"
            hash="catalogo"
            className="inline-flex h-[44px] items-center rounded-[4px] bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/85"
          >
            Continuar explorando
          </Link>
        </div>
      </section>
      <div aria-hidden="true" className="h-[10px] bg-primary" />
    </div>
  )
}

function ReceiptUnavailable({ titleId }: { titleId: string }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 px-6 py-10 text-center">
      <h1 id={titleId} className="text-base/6 font-bold">
        Recibo indisponível
      </h1>
      <p className="text-body text-text-secondary">
        Não foi possível exibir o recibo deste pedido. Recarregue a página para tentar de novo.
      </p>
      <Link
        to="/"
        hash="catalogo"
        className="inline-flex h-[44px] items-center rounded-[4px] bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/85"
      >
        Continuar explorando
      </Link>
    </div>
  )
}

function MetaCell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 md:border-l md:border-primary/60 md:px-4 md:whitespace-nowrap md:first:border-l-0 md:first:pl-4">
      <dt className="font-bold">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
