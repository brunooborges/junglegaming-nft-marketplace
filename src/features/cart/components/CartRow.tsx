import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import { AlertTriangleIcon, MinusIcon, PlusIcon } from 'lucide-react'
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
  'relative inline-flex shrink-0 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 after:absolute after:-inset-2'
/** Desktop: pílula primária 18x28; mobile: círculo de 24 px sobre `surface-raised` com sinal claro. */
const PILL_DESKTOP =
  'h-[28px] w-[18px] bg-primary text-primary-foreground ring-1 ring-ink hover:bg-primary/85'
const PILL_MOBILE =
  'size-6 border border-[#3f2319] bg-surface-raised text-text-primary hover:bg-surface-dark'

type StepperProps = Pick<CartRowProps, 'item' | 'isPending' | 'onQuantityChange' | 'layout'>

function Stepper({ item, isPending, onQuantityChange, layout }: StepperProps) {
  const locked = item.lockedByOrderId !== null
  const max = maxQuantityOf(item)
  const name = item.nft.name
  const isDesktop = layout === 'desktop'
  const pill = cn(PILL_BASE, isDesktop ? PILL_DESKTOP : PILL_MOBILE)
  return (
    <div
      role="group"
      aria-label={`Quantidade de ${name}`}
      className={cn('flex', isDesktop ? 'items-center gap-[13px]' : 'items-start gap-3')}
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
        <MinusIcon
          aria-hidden="true"
          className={isDesktop ? 'size-3' : 'size-2.5'}
          strokeWidth={3}
        />
      </button>
      <output
        aria-label={`Quantidade de ${name}`}
        className={cn(
          'text-center tabular-nums',
          isDesktop ? 'min-w-[10.8px] text-lg' : 'mt-[5.5px] min-w-[9.6px] text-base/6',
        )}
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
        <PlusIcon
          aria-hidden="true"
          className={isDesktop ? 'size-3' : 'size-2.5'}
          strokeWidth={3}
        />
      </button>
    </div>
  )
}

/** Lixeira do quadro (18x20): tampa larga com alça e caçamba de fundo arredondado. */
function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 20"
      width="18"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M1 4.5h16M6.5 4.5v-2.5h5v2.5M2.75 4.5V14a4 4 0 0 0 4 4h4.5a4 4 0 0 0 4-4V4.5" />
    </svg>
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
        'inline-flex size-10 items-center justify-center text-secondary transition-colors hover:text-text-accent disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
    >
      <TrashIcon />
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
      className={cn(
        'truncate text-base font-bold hover:underline',
        layout === 'mobile' && 'absolute top-[9px] right-10 left-[9px] leading-6',
      )}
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
        <div className="grid h-[100px] grid-cols-[100px_minmax(0,1fr)] overflow-hidden rounded-[20px] bg-surface-card">
          <Thumbnail item={item} className="block size-[100px]" />
          <div className="relative min-w-0">
            {nameLink}
            <span className="absolute top-[32.5px] left-[9px] text-[14px]/5 text-secondary">
              Edição: {item.edition.label}
              <span className="sr-only">, {item.nft.collectionName}</span>
            </span>
            <span className="absolute top-[63px] left-[9px] text-[18px]/7 font-bold text-text-accent">
              {unit}
            </span>
            <div className="absolute top-[38px] right-4">{stepper}</div>
            <RemoveButton
              name={item.nft.name}
              disabled={locked || isPending}
              onRemove={onRemove}
              className="absolute top-0.5 right-0.5 size-8 [&_svg]:size-4"
            />
          </div>
        </div>
        <Notes notes={notes} />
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
        <RemoveButton
          name={item.nft.name}
          disabled={locked || isPending}
          onRemove={onRemove}
          className="w-[45px] justify-start"
        />
      </div>
      <Notes notes={notes} />
    </li>
  )
}
