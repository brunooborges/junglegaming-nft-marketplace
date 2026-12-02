import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/features/auth'
import { routeTree } from '@/routeTree.gen'
import { createFakeSession, OUTCOME, type FakeSession } from '@/test/fake-session'

/**
 * A árvore de rotas real (guards, layout `_auth`, raiz) com um gerenciador de sessão falso.
 * O jsdom não tem `matchMedia` funcional: cada teste escolhe desktop (diálogo) ou mobile (página).
 */

function stubViewport(isDesktop: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: isDesktop,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

async function open(path: string, session: FakeSession = createFakeSession()) {
  const queryClient = new QueryClient()
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient, session },
  })
  await router.load()
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider session={session}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { router, session, user: userEvent.setup() }
}

describe('/login and /register on desktop (dialog over the home page)', () => {
  it('renders the marketplace home behind a modal dialog', async () => {
    stubViewport(true)
    await open('/login')

    const dialog = await screen.findByRole('dialog', { name: 'Entrar na sua conta' })

    expect(dialog).toBeVisible()
    // Radix esconde o resto da página de leitores de tela enquanto o diálogo está aberto.
    expect(screen.queryByRole('heading', { name: 'Marketplace de NFTs' })).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Marketplace de NFTs', hidden: true }),
    ).toBeInTheDocument()
  })

  it('has a single document title per screen', async () => {
    stubViewport(true)
    const { router, user } = await open('/login')
    await screen.findByRole('dialog')
    expect(document.querySelectorAll('title')).toHaveLength(1)
    expect(document.title).toBe('Entrar · Kurio')

    await user.click(screen.getByRole('link', { name: 'Criar conta' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/register')
    })
    await waitFor(() => {
      expect(document.title).toBe('Criar conta · Kurio')
    })
    expect(document.querySelectorAll('title')).toHaveLength(1)
  })

  it('keeps the focus inside the dialog when switching between login and register', async () => {
    stubViewport(true)
    const { user } = await open('/login?redirect=%2Fcart')
    const dialog = await screen.findByRole('dialog')

    await user.click(within(dialog).getByRole('link', { name: 'Criar conta' }))

    await screen.findByRole('dialog', { name: 'Criar conta' })
    // Dá um quadro para o RouteAnnouncer agir: ele não pode mover o foco para fora do diálogo.
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })

  it('keeps the redirect when switching and drops the expired reason', async () => {
    stubViewport(true)
    const { router, user } = await open('/login?redirect=%2Fcart&reason=expired')
    expect(await screen.findByText(/Sua sessão expirou/)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Criar conta' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/register')
    })
    expect(router.state.location.search).toEqual({ redirect: '/cart' })
  })

  it('shows the expired notice for reason=expired', async () => {
    stubViewport(true)
    await open('/login?redirect=%2Fcheckout&reason=expired')

    expect(
      await screen.findByText('Sua sessão expirou. Entre novamente para continuar.'),
    ).toBeVisible()
  })

  it('closing with a private redirect goes home, not back into the guard', async () => {
    stubViewport(true)
    const { router, user } = await open('/login?redirect=%2Fcheckout')
    await screen.findByRole('dialog')

    await user.click(screen.getByRole('button', { name: 'Fechar' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closing with a public redirect returns there (Esc)', async () => {
    stubViewport(true)
    const { router, user } = await open('/login?redirect=%2Fnft%2Fnft_001')
    await screen.findByRole('dialog')

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/nft/nft_001')
    })
  })

  it('sanitizes a hostile redirect in the URL', async () => {
    stubViewport(true)
    const { router } = await open('/login?redirect=%2F%2Fevil.com')
    await screen.findByRole('dialog')

    expect(router.state.location.search).toEqual({ redirect: '/' })
  })

  it('logging in navigates to the sanitized redirect', async () => {
    stubViewport(true)
    const session = createFakeSession()
    session.login.mockImplementation(() => {
      session.setState({
        status: 'authenticated',
        identity: { userId: 'usr_a', token: 't', expiresAt: '2099-01-01T00:00:00.000Z' },
      })
      return Promise.resolve(OUTCOME)
    })
    const { router, user } = await open('/login?redirect=%2Fcheckout', session)
    const dialog = await screen.findByRole('dialog')

    await user.type(within(dialog).getByLabelText('E-mail'), 'ana@kurio.test')
    await user.type(within(dialog).getByLabelText('Senha', { selector: 'input' }), 'Ana@Kurio2026')
    await user.click(within(dialog).getByRole('button', { name: 'Entrar' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/checkout')
    })
  })
})

describe('/login and /register on mobile (full page)', () => {
  it('renders a page without the site header, footer or tab bar landmarks visible', async () => {
    stubViewport(false)
    await open('/register')

    expect(
      await screen.findByRole('heading', { name: 'Criar perfil de colecionador' }),
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Criar perfil' })).toBeVisible()
    for (const chrome of [
      screen.getByRole('banner', { hidden: true }),
      screen.getByRole('contentinfo', { hidden: true }),
      screen.getByRole('navigation', { name: 'Navegação rápida', hidden: true }),
    ]) {
      expect(chrome.closest('.max-md\\:hidden')).not.toBeNull()
    }
  })

  it('links the page to the other mode keeping the redirect', async () => {
    stubViewport(false)
    await open('/login?redirect=%2Fcart')

    const link = await screen.findByRole('link', { name: 'Crie uma' })

    expect(link).toHaveAttribute('href', '/register?redirect=%2Fcart')
  })

  it('shows the sign-in title and the social block with the permanent notice', async () => {
    stubViewport(false)
    await open('/login')

    expect(await screen.findByRole('heading', { name: 'Entrar na sua conta' })).toBeVisible()
    expect(screen.getByText('Login social indisponível nesta demonstração.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Continuar com Google' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Continuar com Facebook' })).toBeDisabled()
  })
})

describe('guards on the real route tree', () => {
  it('sends a guest from /checkout to /login with redirect', async () => {
    stubViewport(true)
    const { router } = await open('/checkout')

    await screen.findByRole('dialog')

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: '/checkout' })
  })

  it('shows the inert checkout placeholder to an authenticated user', async () => {
    stubViewport(true)
    await open(
      '/checkout',
      createFakeSession({
        status: 'authenticated',
        identity: { userId: 'usr_a', token: 't', expiresAt: '2099-01-01T00:00:00.000Z' },
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Pagamento' })).toBeVisible()
    expect(screen.getByText('O pagamento ainda não está disponível nesta versão.')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /pagar|comprar|confirmar/i }),
    ).not.toBeInTheDocument()
  })

  it('redirects an authenticated user away from /login', async () => {
    stubViewport(true)
    const { router } = await open(
      '/login?redirect=%2Fcheckout',
      createFakeSession({
        status: 'authenticated',
        identity: { userId: 'usr_a', token: 't', expiresAt: '2099-01-01T00:00:00.000Z' },
      }),
    )

    expect(router.state.location.pathname).toBe('/checkout')
  })

  it('waits for the session boot before rendering any route', async () => {
    stubViewport(true)
    const session = createFakeSession({ status: 'restoring' })
    let release!: () => void
    session.ready = () =>
      new Promise<void>((resolve) => {
        release = resolve
      })
    const queryClient = new QueryClient()
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/'] }),
      context: { queryClient, session },
    })
    const loading = router.load()
    await Promise.resolve()
    expect(router.state.status).toBe('pending')

    release()
    await loading

    expect(router.state.location.pathname).toBe('/')
  })
})
