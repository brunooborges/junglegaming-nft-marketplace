import { Link } from '@tanstack/react-router'
import { PATHS } from '@/lib/paths'
import type { AuthViewProps } from './auth-view'
import { ExpiredNotice } from './ExpiredNotice'
import { LoginForm } from './LoginForm'
import { RegisterForm } from './RegisterForm'
import { SocialBlock } from './SocialBlock'

const PAGE_TITLE = {
  // O quadro de entrada mobile não foi capturado do Figma: título derivado (ARCHITECTURE.md §16).
  login: 'Entrar na sua conta',
  register: 'Criar perfil de colecionador',
} as const

/** Página cheia (mobile): sem cabeçalho nem tab bar, como no Figma. O wordmark leva ao início. */
export function AuthPage({ mode, redirect, reason, onSuccess }: AuthViewProps) {
  const isLogin = mode === 'login'
  return (
    <section
      aria-labelledby="auth-titulo"
      className="mx-auto flex min-h-dvh w-full max-w-[414px] flex-col items-center px-7 pt-16 pb-10"
    >
      <Link
        to={PATHS.home}
        aria-label="Kurio, ir para o início"
        className="rounded-sm text-[32px] leading-10 font-bold tracking-wordmark text-foreground"
      >
        KURIO
      </Link>
      <h1
        id="auth-titulo"
        className="mt-16 mb-6 text-center text-body-lg font-bold text-foreground"
      >
        {PAGE_TITLE[mode]}
      </h1>
      <div className="flex w-full flex-col gap-6">
        {reason === 'expired' ? <ExpiredNotice /> : null}
        {isLogin ? (
          <LoginForm layout="page" onSuccess={onSuccess} />
        ) : (
          <RegisterForm layout="page" onSuccess={onSuccess} />
        )}
        <SocialBlock layout="page" />
      </div>
      <p className="mt-8 text-center text-body-lg text-text-secondary">
        {isLogin ? 'Não tem uma conta? ' : 'Já tem uma conta? '}
        <Link
          to={isLogin ? PATHS.register : PATHS.login}
          search={{ redirect }}
          replace
          className="rounded-sm text-text-accent underline-offset-4 hover:underline"
        >
          {isLogin ? 'Crie uma' : 'Entre'}
        </Link>
      </p>
    </section>
  )
}
