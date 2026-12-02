import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/features/auth'
import type { MockTestKit } from '@/mocks/test/server'
import { createFakeSession, type FakeSession } from './fake-session'
import { renderWithRouter } from './render-with-router'

/** Sem retry: os testes de erro não esperam o backoff (o padrão do app é coberto em query-client.test). */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

export interface RenderWithProvidersOptions {
  path?: string
  session?: FakeSession
  queryClient?: QueryClient
}

/**
 * Renderiza `ui` com o que a árvore real fornece: Query, sessão (falsa) e o Toaster. O roteador é o
 * de `renderWithRouter` (qualquer caminho cai na mesma tela).
 */
export async function renderWithProviders(ui: ReactNode, options: RenderWithProvidersOptions = {}) {
  const {
    path = '/',
    session = createFakeSession(),
    queryClient = createTestQueryClient(),
  } = options
  const rendered = await renderWithRouter(ui, {
    path,
    layout: (outlet) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider session={session}>
          {outlet}
          <Toaster />
        </AuthProvider>
      </QueryClientProvider>
    ),
  })
  return { ...rendered, queryClient, session }
}

/**
 * Sessão falsa autenticada como um usuário da seed: o token vale no servidor mock (`loginAs`) e a
 * identidade do gerenciador é a mesma, então as requisições levam o Bearer certo.
 */
export function authenticatedSession(kit: MockTestKit, user: 'a' | 'b'): FakeSession {
  const token = kit.identity.loginAs(user)
  return createFakeSession({
    status: 'authenticated',
    identity: {
      userId: user === 'a' ? 'usr_a' : 'usr_b',
      token,
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    },
  })
}

/** Resposta controlada por teste: o handler só responde quando `release()` é chamado. */
export function gate() {
  let release: () => void = () => undefined
  const opened = new Promise<void>((resolve) => {
    release = resolve
  })
  return { opened, release }
}
