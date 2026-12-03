import { cn } from '@/lib/utils'
import { ChevronDownIcon, EyeIcon } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import hideSrc from '@/assets/figma/icon-hide.svg'
import { Label } from '@/components/ui/label'
import { ACCOUNT_CONTROL, ACCOUNT_ERROR } from './account-styles'

interface ControlProps {
  id: string
  'aria-invalid': boolean
  'aria-describedby': string | undefined
}

interface AccountFieldProps {
  id: string
  label: string
  required?: boolean
  error?: string | undefined

  srOnlyLabel?: boolean

  gapClassName?: string
  className?: string
  children: (control: ControlProps) => ReactNode
}

export function AccountField({
  id,
  label,
  required = false,
  error,
  srOnlyLabel = false,
  gapClassName = 'gap-[13px]',
  className,
  children,
}: AccountFieldProps) {
  const errorId = `${id}-erro`
  return (
    <div className={cn('flex min-w-0 flex-col', gapClassName, className)}>
      <Label
        htmlFor={id}
        className={cn('h-[22px] text-[15px] leading-[22px] font-normal', srOnlyLabel && 'sr-only')}
      >
        <span>
          {label}
          {required ? (
            <span aria-hidden="true" className="ml-0.5 text-destructive">
              *
            </span>
          ) : null}
        </span>
        {required ? <span className="sr-only"> (obrigatório)</span> : null}
      </Label>
      {children({
        id,
        'aria-invalid': error !== undefined,
        'aria-describedby': error === undefined ? undefined : errorId,
      })}
      {error === undefined ? null : (
        <p id={errorId} className={ACCOUNT_ERROR}>
          {error}
        </p>
      )}
    </div>
  )
}

interface SelectOption {
  value: string
  label: string
}

interface AccountSelectProps extends Omit<ComponentProps<'select'>, 'value' | 'onChange'> {
  value: string
  onValueChange: (value: string) => void
  placeholder: string
  options: readonly SelectOption[]
}

export function AccountSelect({
  value,
  onValueChange,
  placeholder,
  options,
  className,
  ...props
}: AccountSelectProps) {
  return (
    <div className="relative">
      <select
        {...props}
        value={value}
        data-empty={value === ''}
        onChange={(event) => {
          onValueChange(event.target.value)
        }}
        className={cn(
          ACCOUNT_CONTROL,
          'appearance-none pr-10 data-[empty=true]:text-secondary',
          className,
        )}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-text-secondary"
      />
    </div>
  )
}

interface EnsInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  value: string
  onValueChange: (value: string) => void
}

export function EnsInput({ value, onValueChange, className, ...props }: EnsInputProps) {
  return (
    <div className="flex gap-2.5">
      <div className="relative w-[78px] shrink-0">
        <select
          aria-label="Domínio ENS"
          defaultValue=".eth"
          className={cn(ACCOUNT_CONTROL, 'appearance-none pr-7 pl-3.5')}
        >
          <option value=".eth">.eth</option>
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-foreground"
        />
      </div>
      <input
        {...props}
        type="text"
        value={value}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        onChange={(event) => {
          onValueChange(event.target.value)
        }}
        className={cn(ACCOUNT_CONTROL, className)}
      />
    </div>
  )
}

interface AccountPasswordInputProps extends Omit<
  ComponentProps<'input'>,
  'value' | 'onChange' | 'type'
> {
  value: string
  onValueChange: (value: string) => void

  toggleLabel: string
}

export function AccountPasswordInput({
  value,
  onValueChange,
  toggleLabel,
  className,
  ...props
}: AccountPasswordInputProps) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value)
        }}
        className={cn(ACCOUNT_CONTROL, 'pr-12', className)}
      />
      <button
        type="button"
        aria-pressed={visible}
        aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${toggleLabel}`}
        onClick={() => {
          setVisible((current) => !current)
        }}
        className="absolute top-1/2 right-2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-text-secondary"
      >
        {visible ? (
          <EyeIcon aria-hidden="true" className="size-5 text-secondary" />
        ) : (
          <img src={hideSrc} alt="" className="h-[15px] w-[19px]" />
        )}
      </button>
    </div>
  )
}
