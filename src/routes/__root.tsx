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
import { cn } from '@/lib/utils'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet, useRouterState } from '@tanstack/react-router'

export interface RouterContext {
  queryClient: QueryClient
  session: SessionManager
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: ({ context }) => context.session.ready(),
  component: RootLayout,
  notFoundComponent: NotFound,
})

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
