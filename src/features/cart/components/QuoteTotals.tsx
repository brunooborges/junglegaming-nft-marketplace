import { cn } from 'cn'
import type { Quote } from '@/contracts'
import { formatPrice } from '@/features/catalog'
import { compare, parse } from '@/lib/money'

interface QuoteTotalsProps {
  quote: Quote | undefined

  isStale?: boolean
  className?: string

  ruledTotal?: boolean

  totalLabel?: string
}

const PLACEHOLDER = '—'

function formatDiscount(discount: string): string {
  return compare(parse(discount), 0n) === 0 ? '(-) 00.00' : `(-) ${formatPrice(discount)}`
}

export function QuoteTotals({
  quote,
  isStale = false,
  className,
  ruledTotal = false,
  totalLabel = 'Total',
}: QuoteTotalsProps) {
  const value = (pick: (entry: Quote) => string): string =>
    quote === undefined ? PLACEHOLDER : pick(quote)
  return (
    <dl
      aria-busy={quote === undefined || isStale}
      className={cn('flex flex-col gap-2 text-[15px]/[22px]', isStale && 'opacity-60', className)}
    >
      <Row label="Subtotal" amount={value((q) => formatPrice(q.subtotal))} large />
      <Row
        label="Desconto do lançamento"
        amount={value((q) => formatDiscount(q.discount))}
        className="mt-px max-md:mt-[3.5px]"
      />
      <Row
        label="Taxa de rede"
        amount={value((q) => formatPrice(q.networkFee))}
        note="Taxa estimada"
        large
      />
      <div
        className={cn(
          'mt-2.5 flex items-baseline justify-between gap-3 max-md:-mt-[2.5px]',
          ruledTotal && 'mt-0.5 border-t border-primary/[0.62] pt-[6.5px]',
        )}
      >
        <dt className="text-base font-bold">{totalLabel}</dt>
        <dd className="text-[18px]/[27px] font-bold text-text-accent" data-testid="quote-total">
          {value((q) => formatPrice(q.total))}
        </dd>
      </div>
    </dl>
  )
}

interface RowProps {
  label: string
  amount: string

  note?: string
  large?: boolean
  className?: string
}

function Row({ label, amount, note, large = false, className }: RowProps) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', className)}>
      <dt>{label}</dt>
      <dd className={cn(large && 'text-[18px]/[27px] max-md:text-[16px]/6')}>
        {amount}
        {note === undefined ? null : (
          <span className="mt-[7px] block text-right text-[12px]/[18px] text-text-accent max-md:-mt-[3px]">
            {note}
          </span>
        )}
      </dd>
    </div>
  )
}
