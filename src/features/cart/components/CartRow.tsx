import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { AlertTriangleIcon, MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import type { CartItem } from '@/contracts'
import { formatPrice } from '@/features/catalog'
import { describeCartItemIssue } from '../cart-changes'

export type CartLayout = 'desktop' | 'mobile'

interface CartRowProps {
  item: CartItem
  layout: CartLayout
  /** Total da linha vindo da cotação (`QuoteLine.lineTotal`); `undefined` até a cotação chegar ou se travada. */
  lineTotal: string | undefined
  /** Uma mutação desta linha está em voo. */
  isPending: boolean
  /** Falha da última ação nesta linha (já em pt-BR). */
  message: string | undefined
  onQuantityChange: (quantity: number) => void
  onRemove: () => void
}

/** Teto da quantidade: estoque atual, máximo por pedido e 99 (o contrato). Reduzir é sempre permitido. */
function maxQuantityOf(item: CartItem): number {
  return Math.min(item.available, item.edition.maxPerOrder, 99)
}

const PILL_BASE =
  'relative inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-40 after:absolute after:-inset-2'

type StepperProps = Pick<CartRowProps, 'item' | 'isPending' | 'onQuantityChange' | 'layout'>

function Stepper({ item, isPending, onQuantityChange, layout }: StepperProps) {
  const locked = item.lockedByOrderId !== null
  const max = maxQuantityOf(item)
  const name = item.nft.name
  const isDesktop = layout === 'desktop'
  const pill = cn(PILL_BASE, isDesktop ? 'h-[29px] w-[19px]' : 'size-[34px]')
  return (
    <div
      role="group"
      aria-label={`Quantidade de ${name}`}
      className={cn('flex items-center', isDesktop ? 'gap-[15px]' : 'gap-3')}
    >
      <button
        type="button"
        aria-label={`Diminuir quantidade de ${name}`}
        disabled={locked || isPending || item.quantity <= 1}
        onClick={() => {
          onQuantityChange(item.quantity - 1)
        }}
        className={pill}
      >
        <MinusIcon aria-hidden="true" className="size-3" strokeWidth={3} />
      </button>
      <output
        aria-label={`Quantidade de ${name}`}
        className={cn('min-w-3 text-center tabular-nums', isDesktop ? 'text-lg' : 'text-base')}
      >
        {item.quantity}
      </output>
      <button
        type="button"
        aria-label={`Aumentar quantidade de ${name}`}
        disabled={locked || isPending || item.quantity >= max}
        onClick={() => {
          onQuantityChange(item.quantity + 1)
        }}
        className={pill}
      >
        <PlusIcon aria-hidden="true" className="size-3" strokeWidth={3} />
      </button>
    </div>
  )
}

function RemoveButton({
  name,
  disabled,
  onRemove,
  className,
}: {
  name: string
  disabled: boolean
  onRemove: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={`Remover ${name} do carrinho`}
      disabled={disabled}
      onClick={onRemove}
      className={cn(
        'inline-flex size-10 items-center justify-center text-text-secondary transition-colors hover:text-text-accent disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
    >
      <Trash2Icon aria-hidden="true" className="size-5" strokeWidth={1.5} />
    </button>
  )
}

function Thumbnail({ item, className }: { item: CartItem; className: string }) {
  return (
    <Link
      to="/nft/$nftId"
      params={{ nftId: item.nftId }}
      tabIndex={-1}
      aria-hidden="true"
      className={className}
    >
      <img
        src={item.nft.image.src}
        alt=""
        width={item.nft.image.width}
        height={item.nft.image.height}
        loading="lazy"
        className="size-full object-cover"
      />
    </Link>
  )
}

function Notes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null
  return (
    <ul className="flex flex-col gap-1 px-1 text-caption text-text-accent">
      {notes.map((note) => (
        <li key={note} className="flex items-start gap-1.5">
          <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{note}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Linha do carrinho (Figma 11:1278 desktop, 16:360 mobile). Quantidade e remoção ficam desabilitadas
 * com uma mutação da linha em voo ou quando a linha faz parte de um pedido pendente ("Em
 * processamento", D6). Pendências calculadas pelo servidor (preço mudou, esgotado, acima do estoque)
 * aparecem na própria linha, com ícone e texto (nunca só cor); a linha nunca some em silêncio.
 * Um layout por tamanho (sem controles duplicados no DOM, S9-c).
 */
export function CartRow(props: CartRowProps) {
  const { item, layout, lineTotal, isPending, message, onQuantityChange, onRemove } = props
  const locked = item.lockedByOrderId !== null
  const unit = formatPrice(item.unitPrice ?? item.priceAtAdd)
  const notes = [
    ...(locked ? ['Em processamento: este item faz parte de um pedido pendente.'] : []),
    ...item.issues.map(describeCartItemIssue),
    ...(message === undefined ? [] : [message]),
  ]
  const nameLink = (
    <Link
      to="/nft/$nftId"
      params={{ nftId: item.nftId }}
      className="truncate text-base font-bold hover:underline"
    >
      {item.nft.name}
    </Link>
  )
  const stepper = (
    <Stepper
      item={item}
      layout={layout}
      isPending={isPending}
      onQuantityChange={onQuantityChange}
    />
  )

  if (layout === 'mobile') {
    return (
      <li className={cn('flex flex-col gap-2', isPending && 'opacity-70')} aria-busy={isPending}>
        <div className="grid grid-cols-[100px_minmax(0,1fr)] overflow-hidden rounded-[20px] bg-surface-card">
          <Thumbnail item={item} className="block size-[100px]" />
          <div className="flex min-w-0 flex-col justify-center gap-1 py-2 pr-3 pl-[9px]">
            {nameLink}
            <span className="text-body text-secondary">
              Edição: {item.edition.label}
              <span className="sr-only">, {item.nft.collectionName}</span>
            </span>
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-lg font-bold text-text-accent">{unit}</span>
              {stepper}
            </div>
          </div>
        </div>
        <div className="flex items-start justify-between gap-2">
          <Notes notes={notes} />
          <RemoveButton
            name={item.nft.name}
            disabled={locked || isPending}
            onRemove={onRemove}
            className="ml-auto"
          />
        </div>
      </li>
    )
  }

  return (
    <li className={cn('flex flex-col gap-1.5', isPending && 'opacity-70')} aria-busy={isPending}>
      <div className="grid h-[70px] grid-cols-[311px_139px_135px_152px_45px] items-center overflow-hidden rounded-[5px] bg-surface-card">
        <div className="flex h-full min-w-0 items-center gap-4">
          <Thumbnail item={item} className="block size-[70px] shrink-0" />
          <div className="flex min-w-0 flex-col gap-0.5">
            {nameLink}
            <span className="text-body text-secondary">
              Edição: {item.edition.label}
              <span className="sr-only">, {item.nft.collectionName}</span>
            </span>
          </div>
        </div>
        <span className="text-base font-bold text-text-secondary">{unit}</span>
        {stepper}
        <span className="text-base font-bold text-text-accent">
          {lineTotal === undefined ? (
            <span aria-label="Total da linha indisponível">—</span>
          ) : (
            formatPrice(lineTotal)
          )}
        </span>
        <RemoveButton name={item.nft.name} disabled={locked || isPending} onRemove={onRemove} />
      </div>
      <Notes notes={notes} />
    </li>
  )
}
