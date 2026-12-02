import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RouteAnnouncer } from './RouteAnnouncer'

// Not in the app's generated route tree, hence typed as a plain string.
const OTHER_PATH = '/outra' as string
const SAME_TITLE_PATH = '/mesma' as string

async function setup(initialPath = '/') {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <RouteAnnouncer />
        <main id="conteudo" tabIndex={-1}>
          <Outlet />
        </main>
      </>
    ),
  })
  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <title>Início · Kurio</title>,
  })
  const other = createRoute({
    getParentRoute: () => rootRoute,
    path: '/outra',
    component: () => <title>Outra página · Kurio</title>,
  })
  const sameTitle = createRoute({
    getParentRoute: () => rootRoute,
    path: '/mesma',
    component: () => <title>Outra página · Kurio</title>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([home, other, sameTitle]),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await screen.findByRole('main')
  return router
}

describe('RouteAnnouncer', () => {
  it('renders an empty polite live region and does not move focus on first load', async () => {
    await setup()

    const region = screen.getByTestId('route-announcer')
    expect(region).toHaveAttribute('role', 'status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toBeEmptyDOMElement()
    expect(screen.getByRole('main')).not.toHaveFocus()
  })

  it('announces the new title and focuses the main content after client navigation', async () => {
    const router = await setup()

    await act(async () => {
      await router.navigate({ to: OTHER_PATH })
    })

    await waitFor(() => {
      expect(screen.getByTestId('route-announcer')).toHaveTextContent('Outra página · Kurio')
    })
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('announces again when the next page has the same title as the previous one', async () => {
    const router = await setup()
    const region = screen.getByTestId('route-announcer')
    await act(async () => {
      await router.navigate({ to: OTHER_PATH })
    })
    await waitFor(() => {
      expect(region).toHaveTextContent('Outra página · Kurio')
    })

    // Records every text the live region shows from now on: an identical title only counts as a
    // new announcement if the region was cleared in between.
    const seen: string[] = []
    const observer = new MutationObserver(() => {
      seen.push(region.textContent)
    })
    observer.observe(region, { childList: true, characterData: true, subtree: true })
    await act(async () => {
      await router.navigate({ to: SAME_TITLE_PATH })
    })
    await waitFor(() => {
      expect(seen.at(-1)).toBe('Outra página · Kurio')
    })
    observer.disconnect()

    expect(seen).toContain('')
  })

  it('reads the title of the page it navigated to, not the previous one', async () => {
    const router = await setup()

    await act(async () => {
      await router.navigate({ to: OTHER_PATH })
    })

    await waitFor(() => {
      expect(screen.getByTestId('route-announcer')).toHaveTextContent('Outra página · Kurio')
    })
    expect(screen.getByTestId('route-announcer')).not.toHaveTextContent('Início')
  })

  it('stays silent when only the hash changes', async () => {
    const router = await setup()

    await act(async () => {
      await router.navigate({ to: '/', hash: 'busca' })
    })

    expect(screen.getByTestId('route-announcer')).toBeEmptyDOMElement()
    expect(screen.getByRole('main')).not.toHaveFocus()
  })
})
