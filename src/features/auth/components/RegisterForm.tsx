import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { validateRegister } from '../form-errors'
import { useAuth } from '../hooks'
import type { AuthOutcome } from '../session-manager'
import { AuthField, PasswordField } from './AuthField'
import { SUBMIT_CLASS, type AuthLayout } from './field-styles'
import { useAuthSubmit } from './use-auth-submit'

interface RegisterFormProps {
  layout: AuthLayout
  onSuccess: (outcome: AuthOutcome) => void
}

export function RegisterForm({ layout, onSuccess }: RegisterFormProps) {
  const { register } = useAuth()
  const { formRef, errors, isPending, submit, clearField } = useAuthSubmit()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit(
          validateRegister({ username, email, password, confirmPassword }),
          register,
          onSuccess,
        )
      }}
      className="flex flex-col gap-3"
    >
      <AuthField
        id="auth-username"
        label="Nome de usuário"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Nome de usuário"
        value={username}
        onValueChange={(value) => {
          setUsername(value)
          clearField('username')
        }}
        error={errors.fields.username}
        layout={layout}
      />
      <AuthField
        id="auth-email"
        label="E-mail"
        type="email"
        autoComplete="email"
        placeholder="Digite seu e-mail"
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
        autoComplete="new-password"
        placeholder="Senha"
        value={password}
        onValueChange={(value) => {
          setPassword(value)
          clearField('password')
        }}
        error={errors.fields.password}
        layout={layout}
      />
      <PasswordField
        id="auth-confirm-password"
        label="Confirmar senha"
        autoComplete="new-password"
        placeholder="Confirmar senha"
        value={confirmPassword}
        onValueChange={(value) => {
          setConfirmPassword(value)
          clearField('confirmPassword')
        }}
        error={errors.fields.confirmPassword}
        layout={layout}
      />
      <p role="alert" className="text-center text-caption text-destructive empty:sr-only">
        {errors.form}
      </p>
      <Button
        type="submit"
        disabled={isPending}
        className={`${SUBMIT_CLASS[layout]} ${layout === 'page' ? 'mt-7' : 'mt-3'}`}
      >
        {isPending ? 'Criando…' : layout === 'page' ? 'Criar perfil' : 'Criar conta'}
      </Button>
    </form>
  )
}
