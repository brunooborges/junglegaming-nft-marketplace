import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { notifyError } from '@/lib/notify'
import type { AuthOutcome } from '../session-manager'
import { AuthDialog } from './AuthDialog'
import type { AuthViewProps } from './auth-view'
import { AuthPage } from './AuthPage'

export const AUTH_DIALOG_QUERY = '(min-width: 768px)'

interface AuthSurfaceProps extends AuthViewProps {
  background?: ReactNode
}

function announceOutcome(outcome: AuthOutcome): void {
  if (outcome.mergeAdjustments.length > 0) {
    toast.info('Alguns itens do carrinho foram ajustados ao estoque.')
  }
  if (outcome.mergeFailed) {
    notifyError(
      'Não foi possível trazer o carrinho de visitante agora. Tentaremos de novo no próximo acesso.',
    )
  }
}

export function AuthSurface({ background, onSuccess, ...view }: AuthSurfaceProps) {
  const isDialog = useMediaQuery(AUTH_DIALOG_QUERY)
  const handleSuccess = (outcome: AuthOutcome): void => {
    announceOutcome(outcome)
    onSuccess(outcome)
  }

  if (!isDialog) return <AuthPage {...view} onSuccess={handleSuccess} />
  return (
    <>
      {background}
      <AuthDialog {...view} onSuccess={handleSuccess} />
    </>
  )
}
