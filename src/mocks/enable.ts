import { installWindowMock } from './control/window'
import { bootScenariosFromUrl } from './scenarios/boot'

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
