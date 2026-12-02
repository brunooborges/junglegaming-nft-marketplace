/**
 * Evento tipado `sessionExpired`, sem React: o interceptor de resposta publica, e quem cuida da
 * sessão (Passo 7) assina. Vários requests em voo podem expirar juntos, então o assinante deve ser
 * idempotente (a limpeza de sessão roda uma vez, não uma por request).
 */

export interface SessionExpiredEvent {
  code: 'SESSION_EXPIRED' | 'UNAUTHENTICATED'
  requestId?: string | undefined
  /**
   * Token Bearer que a requisição levava (`null` se não levava). O módulo de sessão deve ignorar o
   * evento quando esse token não é mais o da sessão atual: é um 401 atrasado de uma sessão anterior.
   */
  token: string | null
}

export type SessionExpiredListener = (event: SessionExpiredEvent) => void

const listeners = new Set<SessionExpiredListener>()

/** Assina o evento; devolve a função que cancela a assinatura. */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Entrega a todos os assinantes; um assinante com defeito não impede os demais. */
export function emitSessionExpired(event: SessionExpiredEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch (error: unknown) {
      console.error('[session-events] assinante de sessionExpired falhou', error)
    }
  }
}
