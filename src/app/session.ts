import { authApi, createSessionManager } from '@/features/auth'
import { requestsReleased } from '@/lib/http/client'
import { queryClient } from '@/lib/query-client'
import { safeStorage } from '@/lib/storage'
import { createSocketManager } from '@/realtime'

export const socketManager = createSocketManager({ whenReady: requestsReleased })

export const session = createSessionManager({
  queryClient,
  storage: { local: safeStorage('local'), session: safeStorage('session') },
  api: authApi,
  socket: socketManager,
})

export function startSession(): Promise<void> {
  return session.start()
}
