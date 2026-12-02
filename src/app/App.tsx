import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { AuthProvider } from '@/features/auth'
import { queryClient } from '@/lib/query-client'
import { RealtimeProvider } from '@/realtime'
import { router } from './router'
import { session, socketManager } from './session'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider session={session}>
        {/* O socket é do módulo de sessão; o provider só liga os listeners ao Query cache. */}
        <RealtimeProvider sockets={socketManager} session={session}>
          <RouterProvider router={router} />
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
