import { redirect } from '@tanstack/react-router'
import { PATHS } from '@/lib/paths'
import { sanitizeRedirect } from '@/lib/redirect'
import type { SessionManager } from './session-manager'

/**
 * Guards de `beforeLoad` (ARCHITECTURE.md §3 e §8). O gerenciador chega pelo contexto do roteador
 * (`context.session`), então o guard roda antes de qualquer render e sem ler React.
 */

type GuardSession = Pick<SessionManager, 'ready' | 'getState' | 'revalidate'>

interface RequireAuthArgs {
  context: { session: GuardSession }
  location: { href: string }
  /** `true` quando o roteador só pré-carrega a rota (hover/foco no link): não vale uma ida ao servidor. */
  preload?: boolean
}

/**
 * Rota privada: espera o boot, pergunta ao servidor se a sessão ainda vale (assim uma expiração
 * é percebida na navegação, não só no próximo request) e, sem sessão, redireciona para o login com
 * a rota atual em `redirect`. Sessão expirada acrescenta `reason=expired`.
 */
export async function requireAuth({ context, location, preload }: RequireAuthArgs): Promise<void> {
  const { session } = context
  await session.ready()
  if (preload !== true && session.getState().status === 'authenticated') await session.revalidate()

  const { status, endReason } = session.getState()
  if (status === 'authenticated') return
  redirect({
    to: PATHS.login,
    search: { redirect: location.href, reason: endReason === 'expired' ? 'expired' : undefined },
    throw: true,
  })
}

interface RequireGuestArgs {
  context: { session: GuardSession }
  search: { redirect?: string | undefined }
}

/** `/login` e `/register` são só para visitante: quem já entrou vai para o `redirect` (ou `/`). */
export async function requireGuest({ context, search }: RequireGuestArgs): Promise<void> {
  await context.session.ready()
  if (context.session.getState().status !== 'authenticated') return
  redirect({ href: sanitizeRedirect(search.redirect), throw: true })
}
