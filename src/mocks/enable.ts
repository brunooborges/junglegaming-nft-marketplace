import { installWindowMock } from './control/window'
import { bootScenariosFromUrl } from './scenarios/boot'

/**
 * Liga o MSW ANTES do primeiro render (e, depois, antes de criar o socket).
 * O import dinâmico some do bundle de produção: com `VITE_ENABLE_MOCKS` diferente de
 * `'true'`, o Vite resolve a condição em build e descarta o chunk do worker.
 *
 * Ordem: worker → cenários da URL → timers pendentes → `window.__mock` (com `ready`).
 */
export async function enableMocks(
  enabled: boolean = import.meta.env.VITE_ENABLE_MOCKS === 'true',
): Promise<void> {
  if (!enabled) return
  const { worker, app } = await import('./browser')
  await worker.start({ onUnhandledRequest: 'bypass' })
  await bootScenariosFromUrl(app)
  app.scheduleAll()
  installWindowMock(app)
}
