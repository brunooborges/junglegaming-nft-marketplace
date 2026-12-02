import { cn } from 'cn'
import { useState } from 'react'
import { ComingSoon } from '@/components/layout/ComingSoon'
import { Button } from '@/components/ui/button'
import { validateLogin } from '../form-errors'
import { useAuth } from '../hooks'
import type { AuthOutcome } from '../session-manager'
import { AuthField, PasswordField } from './AuthField'
import { SUBMIT_CLASS, type AuthLayout } from './field-styles'
import { useAuthSubmit } from './use-auth-submit'

interface LoginFormProps {
  layout: AuthLayout
  onSuccess: (outcome: AuthOutcome) => void
}

export function LoginForm({ layout, onSuccess }: LoginFormProps) {
  const { login } = useAuth()
  const { formRef, errors, isPending, submit, clearField } = useAuthSubmit()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit(validateLogin({ email, password }), login, onSuccess)
      }}
      className="flex flex-col gap-3"
    >
      <AuthField
        id="auth-email"
        label="E-mail"
        type="email"
        autoComplete="username"
        placeholder="contato@email.com"
        value={email}
        onValueChange={(value) => {
          setEmail(value)
          clearField('email')
        }}
        error={errors.fields.email}
        layout={layout}
      />
      <PasswordField
        id="auth-password"
        label="Senha"
        autoComplete="current-password"
        placeholder="Senha"
        value={password}
        onValueChange={(value) => {
          setPassword(value)
          clearField('password')
        }}
        error={errors.fields.password}
        layout={layout}
      />
      <ComingSoon
        className={cn(
          // 14/20 do Figma. Tamanho literal: o `cn` descarta `text-body` quando há uma classe de cor.
          '-mt-0.5 self-end text-[14px]/5 text-text-accent',
          layout === 'page' ? 'mb-[26px]' : 'mb-2.5',
        )}
      >
        Esqueceu a senha?
      </ComingSoon>
      <p role="alert" className="text-center text-caption text-destructive empty:sr-only">
        {errors.form}
      </p>
      <Button type="submit" disabled={isPending} className={SUBMIT_CLASS[layout]}>
        {isPending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  )
}
