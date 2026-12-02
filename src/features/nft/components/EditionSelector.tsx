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
  /** Mobile usa a mesma lista com o texto do Figma um pouco menor. */
  compact?: boolean
}

/**
 * Seletor de edição (1/1, 1/10, 1/50, ABERTA): grupo de rádio com as quatro pílulas do Figma. Uma
 * edição indisponível fica desabilitada e o motivo aparece em texto e na descrição acessível do
 * próprio rádio (`aria-describedby`), não só em cor ou tooltip.
 */
export function EditionSelector({ editions, selectedId, onSelect, compact }: EditionSelectorProps) {
  const reasonsId = useId()
  const unavailable = editions.flatMap((edition) => {
    const reason = editionUnavailability(edition)
    return reason === null ? [] : [{ edition, reason }]
  })

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[15px] font-bold">Edição:</p>
      <RadioGroup.Root
        aria-label="Edição"
        value={selectedId ?? ''}
        onValueChange={onSelect}
        className="flex flex-wrap gap-2"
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
                'inline-flex h-7 cursor-pointer items-center justify-center rounded-full border border-border px-3 text-body transition-colors hover:border-primary/70 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary/10 data-[state=checked]:text-text-accent',
                compact && 'text-caption',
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
