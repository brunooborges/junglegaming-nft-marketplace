import { cn } from '@/lib/utils'
import { useId } from 'react'
import buyMinus from '@/assets/figma/buybar-minus.svg'
import buyPlus from '@/assets/figma/buybar-plus.svg'
import stepperMinus from '@/assets/figma/stepper-minus.svg'
import stepperPlus from '@/assets/figma/stepper-plus.svg'

interface QuantityStepperProps {
  value: number

  max: number
  onDecrease: () => void
  onIncrease: () => void

  limitNote: string | null

  variant: 'inline' | 'bar'
  disabled?: boolean
}

const BUTTON_BASE =
  'relative inline-flex shrink-0 items-center justify-center rounded-full bg-primary shadow-[0_2px_6px_rgb(0_0_0/0.3)] transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none'

export function QuantityStepper({
  value,
  max,
  onDecrease,
  onIncrease,
  limitNote,
  variant,
  disabled = false,
}: QuantityStepperProps) {
  const noteId = useId()
  const isBar = variant === 'bar'
  const atMax = value >= max
  const showNote = limitNote !== null && atMax && !disabled
  const buttonSize = isBar
    ? 'h-[30px] w-5 after:absolute after:-inset-2 after:content-[""]'
    : 'h-[48.5px] w-[31px]'
  const iconSize = isBar ? 'size-4' : 'size-[26.4px]'

  return (
    <div className={cn('flex flex-col', isBar ? 'gap-0.5' : 'gap-1')}>
      <div
        role="group"
        aria-label="Quantidade"
        className={cn('flex items-center', isBar ? 'gap-2' : 'gap-3')}
      >
        <button
          type="button"
          aria-label="Diminuir quantidade"
          disabled={disabled || value <= 1}
          onClick={onDecrease}
          className={cn(BUTTON_BASE, buttonSize)}
        >
          <img src={isBar ? buyMinus : stepperMinus} alt="" className={iconSize} />
        </button>
        <output
          aria-label="Quantidade"
          className={cn(
            isBar ? 'min-w-6 text-center tabular-nums' : 'min-w-[15px] text-center tabular-nums',
            isBar ? 'text-[18px] font-medium' : 'text-[20px]',
          )}
        >
          {value}
        </output>
        <button
          type="button"
          aria-label="Aumentar quantidade"
          aria-describedby={showNote ? noteId : undefined}
          disabled={disabled || atMax}
          onClick={onIncrease}
          className={cn(BUTTON_BASE, buttonSize)}
        >
          <img src={isBar ? buyPlus : stepperPlus} alt="" className={iconSize} />
        </button>
      </div>
      {showNote ? (
        <p id={noteId} className="text-caption text-text-secondary">
          {limitNote}
        </p>
      ) : null}
    </div>
  )
}
