import { use, useSyncExternalStore } from 'react'
import type { ConnectionStatus } from './controller'
import { RealtimeContext } from './context'

const subscribeNothing = (): (() => void) => () => undefined
const disconnected = (): ConnectionStatus => 'disconnected'

export function useRealtimeStatus(): ConnectionStatus {
  const controller = use(RealtimeContext)
  return useSyncExternalStore(
    controller?.subscribeStatus ?? subscribeNothing,
    controller?.status ?? disconnected,
  )
}
