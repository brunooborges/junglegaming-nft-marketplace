import { cn } from 'cn'
import { RadioGroup } from 'radix-ui'
import { useId } from 'react'
import type { Edition } from '@/contracts'
import { editionUnavailability } from '../edition'

interface EditionSelectorProps {
  editions: readonly Edition[]
  /** Id da edição escolhida; `null` quando nenhuma pode ser comprada. */
  selectedId: string | null
  onSelect: (editionId: string) => void
  className?: string
}

/** Larguras fixas das pílulas do Figma (`edition-pill-*`), por rótulo (os mesmos no desktop e no mobile). */
const PILL_WIDTH: Record<Edition['label'], string> = {
  '1/1': 'w-9',
  '1/10': 'w-[42px]',
  '1/50': 'w-[46px]',
  ABERTA: 'w-[66px]',
}

/**
 * Seletor de edição (1/1, 1/10, 1/50, ABERTA): grupo de rádio com as quatro pílulas do Figma. Uma
 * edição indisponível fica desabilitada e o motivo aparece em texto e na descrição acessível do
 * próprio rádio (`aria-describedby`), não só em cor ou tooltip.
 */
export function EditionSelector({
  editions,
  selectedId,
  onSelect,
  className,
}: EditionSelectorProps) {
  const reasonsId = useId()
  const unavailable = editions.flatMap((edition) => {
    const reason = editionUnavailability(edition)
    return reason === null ? [] : [{ edition, reason }]
  })

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <p className="text-[15px] font-bold">Edição:</p>
      <RadioGroup.Root
        aria-label="Edição"
        value={selectedId ?? ''}
        onValueChange={onSelect}
        className="flex flex-wrap gap-2 lg:gap-1.5"
      >
        {editions.map((edition) => {
          const reason = editionUnavailability(edition)
          return (
            <RadioGroup.Item
              key={edition.id}
              value={edition.id}
              disabled={reason !== null}
              aria-describedby={reason === null ? undefined : `${reasonsId}-${edition.id}`}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center justify-center rounded-full border border-border px-3 text-[14px] transition-colors hover:border-primary/70 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary/10 data-[state=checked]:text-text-accent lg:px-0',
                PILL_WIDTH[edition.label],
              )}
            >
              {edition.label}
            </RadioGroup.Item>
          )
        })}
      </RadioGroup.Root>
      {unavailable.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-caption text-text-secondary">
          {unavailable.map(({ edition, reason }) => (
            <li key={edition.id}>
              <span aria-hidden="true">{edition.label}: </span>
              <span id={`${reasonsId}-${edition.id}`}>{reason}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
