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

import.meta.hot?.dispose(stopSessionEffects)

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
  interface StaticDataRouteOption {
    requiresAuth?: boolean
  }
}
