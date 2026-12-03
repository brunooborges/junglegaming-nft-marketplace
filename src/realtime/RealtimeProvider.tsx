import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import type { Announcer } from './announce'
import { RealtimeContext } from './context'
import {
  createRealtimeController,
  type RealtimeController,
  type RealtimeSession,
} from './controller'
import type { SocketManager } from './socket'

interface RealtimeProviderProps {
  sockets: SocketManager
  session: RealtimeSession
  announce?: Announcer
  children: ReactNode
}

function mirrorStatus(controller: RealtimeController): () => void {
  const root = document.documentElement
  const sync = (): void => {
    root.dataset.realtime = controller.status()
  }
  sync()
  const unsubscribe = controller.subscribeStatus(sync)
  return () => {
    unsubscribe()
    delete root.dataset.realtime
  }
}

export function RealtimeProvider({ sockets, session, announce, children }: RealtimeProviderProps) {
  const queryClient = useQueryClient()
  const [controller] = useState(() =>
    createRealtimeController({
      queryClient,
      sockets,
      session,
      ...(announce === undefined ? {} : { announce }),
    }),
  )
  useEffect(() => {
    const stop = controller.start()
    const stopMirroring = mirrorStatus(controller)
    return () => {
      stopMirroring()
      stop()
    }
  }, [controller])
  return <RealtimeContext value={controller}>{children}</RealtimeContext>
}
