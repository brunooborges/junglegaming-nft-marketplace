export interface SessionExpiredEvent {
  code: 'SESSION_EXPIRED' | 'UNAUTHENTICATED'
  requestId?: string | undefined

  token: string | null
}

export type SessionExpiredListener = (event: SessionExpiredEvent) => void

const listeners = new Set<SessionExpiredListener>()

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitSessionExpired(event: SessionExpiredEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch (error: unknown) {
      console.error('[session-events] assinante de sessionExpired falhou', error)
    }
  }
}
