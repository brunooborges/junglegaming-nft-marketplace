import { Link } from '@tanstack/react-router'
import { PATHS } from '@/lib/paths'
import type { AuthViewProps } from './auth-view'
import { ExpiredNotice } from './ExpiredNotice'
import { LoginForm } from './LoginForm'
import { RegisterForm } from './RegisterForm'
import { SocialBlock } from './SocialBlock'

const PAGE_TITLE = {
  // Cópia do quadro mobile de entrada (16:1022).
  login: 'Entrar',
  register: 'Criar perfil de colecionador',
} as const

/** Página cheia (mobile): sem cabeçalho nem tab bar, como no Figma. O wordmark leva ao início. */
export function AuthPage({ mode, redirect, reason, onSuccess }: AuthViewProps) {
  const isLogin = mode === 'login'
  return (
    <section
      aria-labelledby="auth-titulo"
      className="mx-auto flex min-h-dvh w-full max-w-[414px] flex-col items-center px-7 pt-32 pb-[23px]"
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
        className="mt-[83px] mb-[33px] text-center text-body-lg font-bold text-foreground"
      >
        {PAGE_TITLE[mode]}
      </h1>
      <div className="flex w-full flex-col gap-10">
        {reason === 'expired' ? <ExpiredNotice /> : null}
        {isLogin ? (
          <LoginForm layout="page" onSuccess={onSuccess} />
        ) : (
          <RegisterForm layout="page" onSuccess={onSuccess} />
        )}
        <SocialBlock layout="page" />
      </div>
      <p className="mt-[9px] text-center text-[14px]/5 text-text-secondary">
        {isLogin ? 'Novo na Kurio? ' : 'Já tem uma conta? '}
        <Link
          to={isLogin ? PATHS.register : PATHS.login}
          search={{ redirect }}
          replace
          // Mesma cor do texto no Figma; o sublinhado mantém o link identificável sem depender da cor.
          className="rounded-sm underline underline-offset-4 hover:text-text-accent"
        >
          {isLogin ? 'Crie uma conta' : 'Entre'}
        </Link>
      </p>
    </section>
  )
}
