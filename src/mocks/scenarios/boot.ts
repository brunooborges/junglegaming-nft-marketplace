import type { MockApp } from '@/mocks/app'
import { ScenarioIdSchema, type ScenarioId } from './ids'

export const SCENARIO_PARAM = 'scenario'

function parseScenarioParam(values: readonly string[]): ScenarioId[] {
  const ids: ScenarioId[] = []
  for (const value of values.flatMap((entry) => entry.split(','))) {
    const trimmed = value.trim()
    if (trimmed === '') continue
    const parsed = ScenarioIdSchema.safeParse(trimmed)
    if (parsed.success) ids.push(parsed.data)
    else console.warn(`[mock] cenário desconhecido ignorado: ${trimmed}`)
  }
  return ids
}

export async function bootScenariosFromUrl(app: MockApp, win: Window = window): Promise<void> {
  const url = new URL(win.location.href)
  if (!url.searchParams.has(SCENARIO_PARAM)) return
  const raw = url.searchParams.getAll(SCENARIO_PARAM)
  const ids = parseScenarioParam(raw)
  const requestedAny = raw.some((value) => value.split(',').some((part) => part.trim() !== ''))

  if (ids.length > 0 || !requestedAny) {
    await app.lock.run(() => {
      app.control.setScenarios(ids)
    })
  }
  url.searchParams.delete(SCENARIO_PARAM)
  win.history.replaceState(
    win.history.state as unknown,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  )
}
