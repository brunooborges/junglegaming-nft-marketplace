import { toast } from 'sonner'
import type { SessionManager } from '@/features/auth'
import { isAuthPath, PATHS } from '@/lib/paths'

/** O mínimo do roteador que os efeitos usam (facilita testar com um roteador de verdade ou falso). */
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
}

type EffectsSession = Pick<SessionManager, 'getState' | 'subscribe' | 'onExpired'>

/**
 * Reações do roteador ao ciclo da sessão (ARCHITECTURE.md §8):
 * - expiração em rota privada → login com `redirect=<rota atual>&reason=expired` (o rascunho de
 *   checkout fica no sessionStorage); em rota pública → só um aviso, seguindo como visitante;
 * - logout → início, e os loaders são reavaliados em ambos os casos.
 * Devolve a função que desfaz as assinaturas.
 */
export function installSessionEffects(router: EffectsRouter, session: EffectsSession): () => void {
  const stopExpired = session.onExpired(() => {
    // Navegação em curso: o guard (`requireAuth`) já redireciona para o login com `reason=expired`,
    // e avisar ou invalidar aqui duplicaria o aviso e reiniciaria a navegação. Nas telas de auth
    // não há sessão a avisar.
    if (router.state.status === 'pending' || isAuthPath(router.state.location.pathname)) return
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
  }
}
