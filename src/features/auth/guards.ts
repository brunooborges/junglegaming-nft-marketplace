import { redirect } from '@tanstack/react-router'
import { PATHS } from '@/lib/paths'
import { sanitizeRedirect } from '@/lib/redirect'
import type { SessionManager } from './session-manager'

type GuardSession = Pick<SessionManager, 'ready' | 'getState' | 'revalidate'>

interface RequireAuthArgs {
  context: { session: GuardSession }
  location: { href: string }

  preload?: boolean
}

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

export async function requireGuest({ context, search }: RequireGuestArgs): Promise<void> {
  await context.session.ready()
  if (context.session.getState().status !== 'authenticated') return
  redirect({ href: sanitizeRedirect(search.redirect), throw: true })
}
