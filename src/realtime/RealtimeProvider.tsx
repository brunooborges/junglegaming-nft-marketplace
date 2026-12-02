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
  /** O gerenciador de sockets do app, dono: o módulo de sessão. O provider nunca abre nem fecha. */
  sockets: SocketManager
  session: RealtimeSession
  announce?: Announcer
  children: ReactNode
}

/**
 * Espelha o estado da conexão em `<html data-realtime>`: sinal determinístico para os testes e2e
 * (esperar `connected` antes de emitir eventos) e para depuração, sem texto na tela.
 */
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

/**
 * Liga a camada de tempo real ao Query cache. O efeito só registra e remove listeners no socket
 * atual, então o efeito duplo do StrictMode (liga, desliga, liga) deixa exatamente um conjunto.
 * `sockets`, `session` e `announce` são singletons do app: lidos uma vez, na criação do controlador.
 */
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
