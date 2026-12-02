import { use, useSyncExternalStore } from 'react'
import type { ConnectionStatus } from './controller'
import { RealtimeContext } from './context'

const subscribeNothing = (): (() => void) => () => undefined
const disconnected = (): ConnectionStatus => 'disconnected'

/**
 * Estado da conexão em tempo real. Fora do `RealtimeProvider` é sempre `disconnected` (telas que
 * dependem dele, como o polling de pedido pendente, continuam funcionando em testes isolados).
 */
export function useRealtimeStatus(): ConnectionStatus {
  const controller = use(RealtimeContext)
  return useSyncExternalStore(
    controller?.subscribeStatus ?? subscribeNothing,
    controller?.status ?? disconnected,
  )
}
