import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { useRef, useState } from 'react'
import closeSrc from '@/assets/figma/auth-close.svg'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { MAIN_CONTENT_ID } from '@/components/feedback/RouteAnnouncer'
import { PATHS } from '@/lib/paths'
import { AUTH_COPY, type AuthViewProps } from './auth-view'
import { ExpiredNotice } from './ExpiredNotice'
import { LoginForm } from './LoginForm'
import { RegisterForm } from './RegisterForm'
import { SocialBlock } from './SocialBlock'

const TAB = 'rounded-sm transition-colors hover:text-text-accent'

function ModeLinks({ mode, redirect }: Pick<AuthViewProps, 'mode' | 'redirect'>) {
  const search = { redirect }
  return (
    <nav
      aria-label="Entrar ou criar conta"
      className="flex items-center justify-center gap-2 text-xl/6 font-medium"
    >
      <Link
        to={PATHS.login}
        search={search}
        replace
        aria-current={mode === 'login' ? 'page' : undefined}
        className={cn(TAB, mode === 'login' ? 'text-text-accent' : 'text-foreground')}
      >
        Entrar
      </Link>
      <span aria-hidden="true" className="h-6 w-px bg-text-accent" />
      <Link
        to={PATHS.register}
        search={search}
        replace
        aria-current={mode === 'register' ? 'page' : undefined}
        className={cn(TAB, mode === 'register' ? 'text-text-accent' : 'text-foreground')}
      >
        Criar conta
      </Link>
    </nav>
  )
}

function readOpener(): HTMLElement | null {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || active === document.body) return null
  return active.id === MAIN_CONTENT_ID ? null : active
}

export function AuthDialog({ mode, redirect, reason, onClose, onSuccess }: AuthViewProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  const [opener] = useState(readOpener)
  const copy = AUTH_COPY[mode]

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        ref={contentRef}

        data-auth-dialog=""
        showCloseButton={false}

        overlayClassName="bg-transparent backdrop-blur-none supports-backdrop-filter:backdrop-blur-none"
        onCloseAutoFocus={(event) => {
          if (opener?.isConnected !== true) return
          event.preventDefault()
          opener.focus()
        }}

        onOpenAutoFocus={(event) => {
          event.preventDefault()
          contentRef.current?.querySelector<HTMLElement>('input')?.focus()
        }}
        className={cn(
          'flex w-[500px] flex-col gap-0 overflow-hidden border-0 bg-surface-card p-0 sm:max-w-[500px]',

          mode === 'login' ? 'min-h-[600px] rounded-none' : 'min-h-[656px] rounded-lg',
        )}
      >
        <DialogClose
          aria-label="Fechar"
          className="absolute top-1 right-[5px] inline-flex size-8 items-center justify-center rounded-md hover:bg-surface-raised"
        >
          <img src={closeSrc} alt="" className="size-[18px]" />
        </DialogClose>
        <DialogTitle className="sr-only">{copy.dialogTitle}</DialogTitle>
        <div className="flex flex-col gap-[38px] px-12 pt-[46px]">
          <ModeLinks mode={mode} redirect={redirect} />
          <DialogDescription className="text-center text-[13px]/4 text-foreground">
            {copy.subtitle}
          </DialogDescription>
        </div>
        <div className="flex flex-col gap-6 px-20 pt-6">
          {reason === 'expired' ? <ExpiredNotice /> : null}
          {mode === 'login' ? (
            <LoginForm layout="dialog" onSuccess={onSuccess} />
          ) : (
            <RegisterForm layout="dialog" onSuccess={onSuccess} />
          )}
        </div>
        <div className="flex flex-col px-20 pt-6 pb-6">
          <SocialBlock layout="dialog" />
        </div>
        <div aria-hidden="true" className="mt-auto h-2.5 shrink-0 bg-primary" />
      </DialogContent>
    </Dialog>
  )
}
