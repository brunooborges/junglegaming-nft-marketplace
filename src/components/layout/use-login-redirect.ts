import { useRouterState } from '@tanstack/react-router'
import { isAuthPath, PATHS } from '@/lib/paths'
import { sanitizeRedirect } from '@/lib/redirect'

/**
 * Where "Entrar" leads back to: the current page, except on the home page and on the auth screens
 * themselves (a `redirect` to `/login` would loop). Unknown paths fall back to `/` and are omitted.
 */
export function useLoginRedirect(): string | undefined {
  const href = useRouterState({ select: (state) => state.location.href })
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  if (isAuthPath(pathname)) return undefined
  const target = sanitizeRedirect(href)
  return target === PATHS.home ? undefined : target
}
