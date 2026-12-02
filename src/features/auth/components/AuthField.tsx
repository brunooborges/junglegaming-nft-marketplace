import { EyeIcon } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import hideSrc from '@/assets/figma/icon-hide.svg'
import hideMobileSrc from '@/assets/figma/icon-hide-mobile.svg'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from 'cn'
import { FIELD_CLASS, FIELD_ERROR_CLASS, type AuthLayout } from './field-styles'

interface AuthFieldProps extends Omit<ComponentProps<'input'>, 'id' | 'value' | 'onChange'> {
  id: string
  /** Rótulo acessível; o Figma mostra só o placeholder, então o rótulo fica visível só a leitores de tela. */
  label: string
  value: string
  onValueChange: (value: string) => void
  error?: string | undefined
  layout: AuthLayout
}

/** Campo com rótulo explícito, `aria-invalid` e a mensagem ligada por `aria-describedby`. */
export function AuthField({
  id,
  label,
  value,
  onValueChange,
  error,
  layout,
  className,
  children,
  ...props
}: AuthFieldProps & { children?: React.ReactNode }) {
  const errorId = `${id}-erro`
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <div className="relative">
        <Input
          {...props}
          id={id}
          value={value}
          onChange={(event) => {
            onValueChange(event.target.value)
          }}
          aria-invalid={error !== undefined}
          aria-describedby={error !== undefined ? errorId : undefined}
          className={cn(FIELD_CLASS[layout], className)}
        />
        {children}
      </div>
      {error !== undefined ? (
        <p id={errorId} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

type PasswordFieldProps = Omit<AuthFieldProps, 'type' | 'children'>

/** Senha com botão de mostrar/ocultar (`aria-pressed`, operável por teclado). */
export function PasswordField(props: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  return (
    <AuthField {...props} type={visible ? 'text' : 'password'} className="pr-12">
      <button
        type="button"
        aria-pressed={visible}
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        onClick={() => {
          setVisible((current) => !current)
        }}
        className="absolute top-1/2 right-2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-text-secondary"
      >
        {visible ? (
          <EyeIcon aria-hidden="true" className="size-5 text-secondary" />
        ) : (
          <img
            src={props.layout === 'page' ? hideMobileSrc : hideSrc}
            alt=""
            className="h-[15px] w-[19px]"
          />
        )}
      </button>
    </AuthField>
  )
}
