import type { MockApp } from '@/mocks/app'
import { ScenarioIdSchema, type ScenarioId } from './ids'

/** Parâmetro de URL que seleciona cenários na carga (contracts §7). */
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

/**
 * `?scenario=a,b`: ativa os cenários no boot (depois do worker, antes do primeiro render),
 * persiste e remove o parâmetro da URL com `history.replaceState` (S5-a): recarregar a página não
 * reativa one-shots nem expira sessões de novo. Sem o parâmetro, mantém o que está persistido.
 */
export async function bootScenariosFromUrl(app: MockApp, win: Window = window): Promise<void> {
  const url = new URL(win.location.href)
  if (!url.searchParams.has(SCENARIO_PARAM)) return
  const raw = url.searchParams.getAll(SCENARIO_PARAM)
  const ids = parseScenarioParam(raw)
  const requestedAny = raw.some((value) => value.split(',').some((part) => part.trim() !== ''))
  // Só ids desconhecidos: não zera o que estava persistido (um erro de digitação não desliga nada).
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
