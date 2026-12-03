import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/features/auth'
import type { MockTestKit } from '@/mocks/test/server'
import { createFakeSession, type FakeSession } from './fake-session'
import { renderWithRouter } from './render-with-router'

export function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

export interface RenderWithProvidersOptions {
  path?: string
  session?: FakeSession
  queryClient?: QueryClient
}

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

export function gate() {
  let release: () => void = () => undefined
  const opened = new Promise<void>((resolve) => {
    release = resolve
  })
  return { opened, release }
}
