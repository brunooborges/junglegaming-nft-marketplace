import { authApi, createSessionManager } from '@/features/auth'
import { queryClient } from '@/lib/query-client'
import { safeStorage } from '@/lib/storage'
import { createSocketManager } from '@/realtime'

/**
 * Singletons da sessão, fora do React: o roteador (guards) e a árvore (AuthProvider) usam o mesmo
 * gerenciador. O socket é o do app: a sessão o abre e fecha, e o `RealtimeProvider` registra os listeners.
 */
export const socketManager = createSocketManager()

export const session = createSessionManager({
  queryClient,
  storage: { local: safeStorage('local'), session: safeStorage('session') },
  api: authApi,
  socket: socketManager,
})

/** Registra o provedor de auth e restaura a sessão guardada (chamado pelo `main.tsx`, depois dos mocks). */
export function startSession(): Promise<void> {
  return session.start()
}
