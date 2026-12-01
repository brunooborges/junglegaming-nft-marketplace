/**
 * Liga o MSW ANTES do primeiro render (e, depois, antes de criar o socket).
 * O import dinâmico some do bundle de produção: com `VITE_ENABLE_MOCKS` diferente de
 * `'true'`, o Vite resolve a condição em build e descarta o chunk do worker.
 */
export async function enableMocks(
  enabled: boolean = import.meta.env.VITE_ENABLE_MOCKS === 'true',
): Promise<void> {
  if (!enabled) return
  const { worker } = await import('./browser')
  await worker.start({ onUnhandledRequest: 'bypass' })
}
