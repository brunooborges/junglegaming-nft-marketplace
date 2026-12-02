import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'

interface RenderWithRouterOptions {
  /** Initial pathname (with optional search/hash) for the in-memory history. */
  path?: string
  /** Rendered once around the matched route (layout components under test). */
  layout?: (outlet: ReactNode) => ReactNode
}

/**
 * Renders `ui` inside a real TanStack router with a catch-all route, so that `Link`,
 * `useLocation` and friends behave exactly as in the app, for any pathname.
 */
export async function renderWithRouter(ui: ReactNode, options: RenderWithRouterOptions = {}) {
  const { path = '/', layout } = options
  const rootRoute = createRootRoute({
    component: () => {
      const outlet = <Outlet />
      return layout ? layout(outlet) : outlet
    },
  })
  const catchAll = createRoute({
    getParentRoute: () => rootRoute,
    path: '$',
    component: () => ui,
  })
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => ui,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, catchAll]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  const utils = render(<RouterProvider router={router} />)
  return { router, ...utils }
}
