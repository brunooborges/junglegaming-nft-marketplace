import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet, useRouterState } from '@tanstack/react-router'
import { cn } from 'cn'
import { DevScenarios } from '@/app/DevScenarios'
import { Devtools } from '@/app/Devtools'
import { NotFound } from '@/components/feedback/NotFound'
import { MAIN_CONTENT_ID, RouteAnnouncer } from '@/components/feedback/RouteAnnouncer'
import { MobileTabBar } from '@/components/layout/MobileTabBar'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import type { AccountSummary } from '@/components/layout/account'
import { Toaster } from '@/components/ui/sonner'
import { useAuth, useSessionUser, type SessionManager } from '@/features/auth'
import { useCartCount } from '@/features/cart'
import { isAuthPath, isCartFlowPath, isNftDetailPath } from '@/lib/paths'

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
 * Abaixo de md as telas de login/cadastro, o detalhe do NFT (herói + barra de compra), o carrinho e o
 * pagamento são páginas cheias, sem cabeçalho, rodapé nem tab bar (Figma).
 */
function RootLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { status, logout } = useAuth()
  const user = useSessionUser()
  const cartCount = useCartCount()
  const isCartFlow = isCartFlowPath(pathname)
  const hideChromeOnMobile =
    isAuthPath(pathname) || isNftDetailPath(pathname) || isCartFlow ? 'max-md:hidden' : undefined
  const account: AccountSummary | null =
    status === 'authenticated'
      ? {
          name: user?.displayName ?? 'Minha conta',
          avatarUrl: user?.avatarUrl ?? null,
          onLogout: () => {
            void logout()
          },
        }
      : null

  return (
    // A casca da página tem no máximo 1440 px (o quadro do Figma), centrada; o fundo `ink` do body
    // preenche o resto. O conteúdo de 1200 px fica dentro (`container-page`).
    <div className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <div className={cn(hideChromeOnMobile)}>
        <SiteHeader account={account} cartCount={cartCount} showDivider={!isCartFlow} />
      </div>
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <div className={cn(hideChromeOnMobile)}>
        <SiteFooter />
      </div>
      <div className={cn(hideChromeOnMobile)}>
        <MobileTabBar cartCount={cartCount} />
      </div>
      <RouteAnnouncer />
      <Toaster />
      <Devtools />
      <DevScenarios />
    </div>
  )
}
