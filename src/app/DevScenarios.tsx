import { lazy, Suspense } from 'react'

// A condição literal é resolvida em build: sem `VITE_ENABLE_MOCKS=true` o Rollup elimina o ramo e
// o `import()`, então o chunk do painel nem é emitido (verificado em dist/assets, como o do MSW).
const ScenarioPanel =
  import.meta.env.VITE_ENABLE_MOCKS === 'true'
    ? lazy(() => import('./ScenarioPanel').then((m) => ({ default: m.ScenarioPanel })))
    : null

/** Painel flutuante de cenários do mock (S5-Q2): só existe no build de demonstração. */
export function DevScenarios() {
  if (!ScenarioPanel) return null

  return (
    <Suspense fallback={null}>
      <ScenarioPanel />
    </Suspense>
  )
}
