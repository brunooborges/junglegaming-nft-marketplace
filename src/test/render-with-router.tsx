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
  path?: string

  layout?: (outlet: ReactNode) => ReactNode
}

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
