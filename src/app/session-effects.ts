import { toast } from 'sonner'
import type { SessionManager } from '@/features/auth'
import { isAuthPath, PATHS } from '@/lib/paths'

interface EffectsRouter {
  state: {
    status: 'idle' | 'pending'
    matches: readonly { staticData?: { requiresAuth?: boolean | undefined } | undefined }[]
    location: { href: string; pathname: string }
  }
  navigate: (options: {
    to: string
    search?: Record<string, unknown>
    replace?: boolean
  }) => Promise<unknown>
  invalidate: () => Promise<unknown>
  subscribe: (event: 'onResolved', listener: () => void) => () => void
}

type EffectsSession = Pick<SessionManager, 'getState' | 'subscribe' | 'onExpired'>

export function installSessionEffects(router: EffectsRouter, session: EffectsSession): () => void {
  function leaveExpiredPage(): void {
    if (isAuthPath(router.state.location.pathname)) return
    const onPrivateRoute = router.state.matches.some(
      (match) => match.staticData?.requiresAuth === true,
    )
    if (onPrivateRoute) {
      void router.navigate({
        to: PATHS.login,
        search: { redirect: router.state.location.href, reason: 'expired' },
        replace: true,
      })
    } else {
      toast.info('Sua sessão expirou.')
    }
    void router.invalidate()
  }

  const waiting = new Set<() => void>()
  const stopExpired = session.onExpired(() => {
    if (router.state.status !== 'pending') {
      leaveExpiredPage()
      return
    }
    const stopWaiting = router.subscribe('onResolved', () => {
      stopWaiting()
      waiting.delete(stopWaiting)
      if (session.getState().status !== 'authenticated') leaveExpiredPage()
    })
    waiting.add(stopWaiting)
  })

  let previous = session.getState()
  const stopState = session.subscribe(() => {
    const current = session.getState()
    const loggedOut =
      previous.status === 'authenticated' &&
      current.status === 'guest' &&
      current.endReason === 'logout'
    previous = current
    if (!loggedOut) return
    void router.navigate({ to: PATHS.home })
    void router.invalidate()
  })

  return () => {
    stopExpired()
    stopState()
    for (const stopWaiting of waiting) stopWaiting()
    waiting.clear()
  }
}
