import { createRouter } from '@tanstack/react-router'
import { RouteError } from '@/components/feedback/RouteError'
import { RoutePending } from '@/components/feedback/RoutePending'
import { queryClient } from '@/lib/query-client'
import { routeTree } from '@/routeTree.gen'
import { session } from './session'
import { installSessionEffects } from './session-effects'

export const router = createRouter({
  routeTree,
  context: { queryClient, session },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: RouteError,
  defaultPendingComponent: RoutePending,
  scrollRestoration: true,
})

const stopSessionEffects = installSessionEffects(router, session)
// Em HMR este módulo é reavaliado: sem soltar as assinaturas, cada recarga empilharia outra.
import.meta.hot?.dispose(stopSessionEffects)

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
  interface StaticDataRouteOption {
    /** Rota privada: uma expiração de sessão aqui leva ao login com `redirect` (session-effects). */
    requiresAuth?: boolean
  }
}
