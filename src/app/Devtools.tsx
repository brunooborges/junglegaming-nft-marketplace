import { lazy, Suspense } from 'react'

const RouterDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-router-devtools').then((m) => ({
        default: m.TanStackRouterDevtools,
      })),
    )
  : null
const QueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
    )
  : null

export function Devtools() {
  if (!RouterDevtools || !QueryDevtools) return null

  return (
    <Suspense fallback={null}>
      <RouterDevtools position="top-right" />
      <QueryDevtools buttonPosition="bottom-right" />
    </Suspense>
  )
}
