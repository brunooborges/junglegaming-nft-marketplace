import { lazy, Suspense } from 'react'

const ScenarioPanel =
  import.meta.env.VITE_ENABLE_MOCKS === 'true'
    ? lazy(() => import('./ScenarioPanel').then((m) => ({ default: m.ScenarioPanel })))
    : null

export function DevScenarios() {
  if (!ScenarioPanel) return null

  return (
    <Suspense fallback={null}>
      <ScenarioPanel />
    </Suspense>
  )
}
