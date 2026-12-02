import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { requireAuth, requireGuest } from './guards'
import { authSearchSchema } from './search'
import type { SessionState } from './session-manager'

/** Roteador de verdade (histórico em memória) com um gerenciador de sessão falso e controlável. */

type GuardSession = Parameters<typeof requireAuth>[0]['context']['session']

function fakeSession(initial: Partial<SessionState> = {}) {
  let state: SessionState = {
    status: 'guest',
    identity: null,
    endReason: null,
    guestId: 'g',
    ...initial,
  }
  const revalidate = vi.fn(() => Promise.resolve())
  const session: GuardSession = {
    ready: () => Promise.resolve(),
    getState: () => state,
    revalidate,
  }
  return {
    session,
    revalidate,
    set: (next: Partial<SessionState>): void => {
      state = { ...state, ...next }
    },
  }
}

const AUTHENTICATED: Partial<SessionState> = {
  status: 'authenticated',
  identity: { userId: 'usr_a', token: 't', expiresAt: '2099-01-01T00:00:00.000Z' },
}

async function setup(session: GuardSession, initialPath: string) {
  const root = createRootRouteWithContext<{ session: GuardSession }>()()
  const home = createRoute({ getParentRoute: () => root, path: '/' })
  const checkout = createRoute({
    getParentRoute: () => root,
    path: '/checkout',
    beforeLoad: requireAuth,
  })
  const login = createRoute({
    getParentRoute: () => root,
    path: '/login',
    validateSearch: authSearchSchema,
    beforeLoad: requireGuest,
  })
  const nft = createRoute({ getParentRoute: () => root, path: '/nft/$id' })
  const router = createRouter({
    routeTree: root.addChildren([home, checkout, login, nft]),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
    context: { session },
  })
  await router.load()
  return router
}

describe('requireAuth', () => {
  it('sends a guest to /login with the current location as redirect', async () => {
    const { session } = fakeSession()

    const router = await setup(session, '/checkout')

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: '/checkout' })
  })

  it('keeps search and hash of the original location in the redirect', async () => {
    const { session } = fakeSession()

    const router = await setup(session, '/checkout?cupom=KURIO10#resumo')

    expect(router.state.location.search).toEqual({ redirect: '/checkout?cupom=KURIO10#resumo' })
  })

  it('adds reason=expired when the session ended by expiry', async () => {
    const { session } = fakeSession({ endReason: 'expired' })

    const router = await setup(session, '/checkout')

    expect(router.state.location.search).toEqual({ redirect: '/checkout', reason: 'expired' })
  })

  it('does not add a reason after an explicit logout', async () => {
    const { session } = fakeSession({ endReason: 'logout' })

    const router = await setup(session, '/checkout')

    expect(router.state.location.search).toEqual({ redirect: '/checkout' })
  })

  it('lets an authenticated user in after asking the server (revalidate)', async () => {
    const { session, revalidate } = fakeSession(AUTHENTICATED)

    const router = await setup(session, '/checkout')

    expect(router.state.location.pathname).toBe('/checkout')
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it('redirects when the server says the session expired during revalidation', async () => {
    const { session, revalidate, set } = fakeSession(AUTHENTICATED)
    revalidate.mockImplementation(() => {
      set({ status: 'guest', identity: null, endReason: 'expired' })
      return Promise.resolve()
    })

    const router = await setup(session, '/checkout')

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: '/checkout', reason: 'expired' })
  })

  it('skips the server round trip when the router only preloads the route', async () => {
    const { session, revalidate } = fakeSession(AUTHENTICATED)
    const router = await setup(session, '/')

    await router.preloadRoute({ to: '/checkout' })

    expect(revalidate).not.toHaveBeenCalled()
  })

  it('does not ask the server for a guest', async () => {
    const { session, revalidate } = fakeSession()

    await setup(session, '/checkout')

    expect(revalidate).not.toHaveBeenCalled()
  })
})

describe('requireGuest', () => {
  it('lets a guest see /login', async () => {
    const { session } = fakeSession()

    const router = await setup(session, '/login?redirect=%2Fcheckout')

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: '/checkout' })
  })

  it('sends an authenticated user to the sanitized redirect', async () => {
    const { session } = fakeSession(AUTHENTICATED)

    const router = await setup(session, '/login?redirect=%2Fnft%2Fnft_001%3Fx%3D1')

    expect(router.state.location.pathname).toBe('/nft/nft_001')
    expect(router.state.location.searchStr).toBe('?x=1')
  })

  it('sends an authenticated user home when the redirect is hostile', async () => {
    const { session } = fakeSession(AUTHENTICATED)

    const router = await setup(session, '/login?redirect=%2F%2Fevil.com')

    expect(router.state.location.pathname).toBe('/')
  })

  it('sends an authenticated user home without a redirect', async () => {
    const { session } = fakeSession(AUTHENTICATED)

    const router = await setup(session, '/login')

    expect(router.state.location.pathname).toBe('/')
  })
})
