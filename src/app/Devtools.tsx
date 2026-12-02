import { lazy, Suspense } from 'react'

// `import.meta.env.DEV` is a build-time constant: in production Rollup removes these branches
// together with the dynamic imports, so no devtools chunk is emitted at all.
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
      <RouterDevtools position="bottom-right" />
      <QueryDevtools buttonPosition="bottom-left" />
    </Suspense>
  )
}
