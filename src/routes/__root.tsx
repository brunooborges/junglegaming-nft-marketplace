import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { Devtools } from '@/app/Devtools'
import { NotFound } from '@/components/feedback/NotFound'

export interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
})

function RootLayout() {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-visible:ring-2 focus-visible:ring-ring"
      >
        Pular para o conteúdo
      </a>
      <header className="border-b border-border px-4 py-3">
        <Link to="/" className="font-semibold">
          Kurio
        </Link>
      </header>
      <main id="conteudo" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <Devtools />
    </>
  )
}
