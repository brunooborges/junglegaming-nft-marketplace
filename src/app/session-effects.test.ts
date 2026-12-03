import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRouter } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { routeTree } from '@/routeTree.gen'
import { createFakeSession, type FakeSession } from '@/test/fake-session'
import { installSessionEffects } from './session-effects'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn() } }))

const AUTHENTICATED = {
  status: 'authenticated' as const,
  identity: { userId: 'usr_a', token: 't', expiresAt: '2099-01-01T00:00:00.000Z' },
}

async function setup(path: string, session: FakeSession) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient(), session },
  })
  await router.load()
  const stop = installSessionEffects(router, session)
  return { router, stop }
}

function withExpiry(session: FakeSession) {
  let listener: (info: { userId: string }) => void = () => undefined
  session.onExpired = (next) => {
    listener = next
    return () => undefined
  }
  return {
    expire: (): void => {
      listener({ userId: 'usr_a' })
    },
  }
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('expiry during a navigation to a private route', () => {
  it('leaves the redirect to the guard: one notice, no toast, no invalidation', async () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)

    session.revalidate = () => {
      session.setState({ status: 'guest', identity: null, endReason: 'expired' })
      expire()
      return Promise.resolve()
    }
    const { router } = await setup('/', session)
    const invalidate = vi.spyOn(router, 'invalidate')

    await router.navigate({ to: '/checkout' })

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: '/checkout', reason: 'expired' })
    expect(toast.info).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })

  it.each([
    ['the login screen', { status: 'idle' as const, pathname: '/login' }],
    ['the register screen', { status: 'idle' as const, pathname: '/register' }],
  ])('does nothing on %s', (_label, { status, pathname }) => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const navigate = vi.fn(() => Promise.resolve())
    const invalidate = vi.fn(() => Promise.resolve())
    installSessionEffects(
      {
        state: { status, matches: [], location: { href: pathname, pathname } },
        navigate,
        invalidate,
        subscribe: () => () => undefined,
      },
      session,
    )

    expire()

    expect(toast.info).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })
})

describe('expiry while a navigation is still pending', () => {
  function pendingRouter() {
    let resolved: () => void = () => undefined
    const router = {
      state: {
        status: 'pending' as 'idle' | 'pending',
        matches: [] as { staticData?: { requiresAuth?: boolean } }[],
        location: { href: '/', pathname: '/' },
      },
      navigate: vi.fn(() => Promise.resolve()),
      invalidate: vi.fn(() => Promise.resolve()),
      subscribe: vi.fn((_event: 'onResolved', listener: () => void) => {
        resolved = listener
        return () => undefined
      }),
    }
    const settle = (pathname: string, requiresAuth: boolean): void => {
      router.state = {
        status: 'idle',
        matches: [{ staticData: { requiresAuth } }],
        location: { href: pathname, pathname },
      }
      resolved()
    }
    return { router, settle }
  }

  it('redirects to login once the navigation settles on a private route the guard already let through', () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const { router, settle } = pendingRouter()
    installSessionEffects(router, session)

    session.setState({ status: 'guest', identity: null, endReason: 'expired' })
    expire()
    expect(router.navigate).not.toHaveBeenCalled()

    settle('/checkout', true)

    expect(router.navigate).toHaveBeenCalledWith({
      to: '/login',
      search: { redirect: '/checkout', reason: 'expired' },
      replace: true,
    })
  })

  it('does nothing when the guard already sent the navigation to login', () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const { router, settle } = pendingRouter()
    installSessionEffects(router, session)

    session.setState({ status: 'guest', identity: null, endReason: 'expired' })
    expire()
    settle('/login', false)

    expect(router.navigate).not.toHaveBeenCalled()
    expect(router.invalidate).not.toHaveBeenCalled()
    expect(toast.info).not.toHaveBeenCalled()
  })

  it('does nothing when the user signed in again before the navigation settled', () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const { router, settle } = pendingRouter()
    installSessionEffects(router, session)

    expire()
    settle('/checkout', true)

    expect(router.navigate).not.toHaveBeenCalled()
  })
})

describe('installSessionEffects', () => {
  it('sends the user from a private route to login with redirect and reason=expired', async () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const { router } = await setup('/checkout', session)
    session.setState({ status: 'guest', identity: null, endReason: 'expired' })

    expire()

    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({ redirect: '/checkout', reason: 'expired' })
  })

  it('keeps the search of the private page in the redirect', async () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const { router } = await setup('/checkout?cupom=KURIO10', session)
    session.setState({ status: 'guest', identity: null, endReason: 'expired' })

    expire()

    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({
      redirect: '/checkout?cupom=KURIO10',
      reason: 'expired',
    })
  })

  it('only shows a notice on a public route and stays there', async () => {
    const session = createFakeSession(AUTHENTICATED)
    const { expire } = withExpiry(session)
    const { router } = await setup('/', session)
    session.setState({ status: 'guest', identity: null, endReason: 'expired' })

    expire()

    expect(toast.info).toHaveBeenCalledWith('Sua sessão expirou.')
    expect(router.state.location.pathname).toBe('/')
  })

  it('goes home after a logout, from a private page too', async () => {
    const session = createFakeSession(AUTHENTICATED)
    const { router } = await setup('/checkout', session)

    session.setState({ status: 'guest', identity: null, endReason: 'logout' })

    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
  })

  it('does not navigate for state changes that are not a logout', async () => {
    const session = createFakeSession()
    const { router } = await setup('/login', session)

    session.setState({ status: 'authenticated', identity: AUTHENTICATED.identity })

    expect(router.state.location.pathname).toBe('/login')
  })

  it('stops reacting after the returned cleanup', async () => {
    const session = createFakeSession(AUTHENTICATED)
    const { router, stop } = await setup('/checkout', session)
    stop()

    session.setState({ status: 'guest', identity: null, endReason: 'logout' })
    await Promise.resolve()

    expect(router.state.location.pathname).toBe('/checkout')
  })
})
