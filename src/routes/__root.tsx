import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet, useRouterState } from '@tanstack/react-router'
import { cn } from 'cn'
import { Devtools } from '@/app/Devtools'
import { NotFound } from '@/components/feedback/NotFound'
import { MAIN_CONTENT_ID, RouteAnnouncer } from '@/components/feedback/RouteAnnouncer'
import { MobileTabBar } from '@/components/layout/MobileTabBar'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import type { AccountSummary } from '@/components/layout/account'
import { Toaster } from '@/components/ui/sonner'
import { useAuth, useSessionUser, type SessionManager } from '@/features/auth'
import { isAuthPath, isNftDetailPath } from '@/lib/paths'

export interface RouterContext {
  queryClient: QueryClient
  session: SessionManager
}

export const Route = createRootRouteWithContext<RouterContext>()({
  // Nenhuma rota carrega antes de o boot da sessão terminar (sessão restaurada ou visitante).
  beforeLoad: ({ context }) => context.session.ready(),
  component: RootLayout,
  notFoundComponent: NotFound,
})

/**
 * Abaixo de md as telas de login/cadastro e o detalhe do NFT (herói + barra de compra) são páginas
 * cheias, sem cabeçalho, rodapé nem tab bar (Figma).
 */
function RootLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { status, logout } = useAuth()
  const user = useSessionUser()
  const hideChromeOnMobile =
    isAuthPath(pathname) || isNftDetailPath(pathname) ? 'max-md:hidden' : undefined
  const account: AccountSummary | null =
    status === 'authenticated'
      ? {
          name: user?.displayName ?? 'Minha conta',
          onLogout: () => {
            void logout()
          },
        }
      : null

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <div className={cn(hideChromeOnMobile)}>
        <SiteHeader account={account} />
      </div>
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <div className={cn(hideChromeOnMobile)}>
        <SiteFooter />
      </div>
      <div className={cn(hideChromeOnMobile)}>
        <MobileTabBar />
      </div>
      <RouteAnnouncer />
      <Toaster />
      <Devtools />
    </div>
  )
}
