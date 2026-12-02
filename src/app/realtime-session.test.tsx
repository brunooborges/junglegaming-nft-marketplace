import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { io, type Socket } from 'socket.io-client'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { authApi, createSessionManager } from '@/features/auth'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { setupMockServer } from '@/mocks/test/server'
import { eventually, settle } from '@/mocks/test/socket-client'
import {
  createSocketManager,
  RealtimeProvider,
  type Announcer,
  type SocketFactory,
} from '@/realtime'
import { orderUpdatedEvent } from '@/test/realtime-events'

/**
 * Ciclo de vida completo: gerenciador de sessão REAL (login, logout, troca de usuário) + socket REAL
 * + `RealtimeProvider` em StrictMode. Prova o critério "sem vazamento de listeners entre logout e
 * login" e que um evento privado só é aplicado para a identidade atual.
 */

const { app } = setupMockServer()
const ana = PUBLIC_FIXTURES.users.a
const bia = PUBLIC_FIXTURES.users.b
const EVENTS = ['nft.updated', 'order.updated', 'wallet.disconnected'] as const

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => {
      data.clear()
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const created: Socket[] = []
  const factory: SocketFactory = (url, options) => {
    const socket = io(url, options)
    created.push(socket)
    return socket
  }
  const sockets = createSocketManager({ url: window.location.origin, factory })
  const session = createSessionManager({
    queryClient,
    storage: { local: memoryStorage(), session: memoryStorage() },
    api: authApi,
    socket: sockets,
  })
  const announce = vi.fn<Announcer>()
  cleanups.push(() => {
    session.dispose()
    sockets.disconnect()
    queryClient.clear()
  })
  const view = render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RealtimeProvider sockets={sockets} session={session} announce={announce}>
          {null}
        </RealtimeProvider>
      </QueryClientProvider>
    </StrictMode>,
  )
  cleanups.push(view.unmount)
  return { session, sockets, created, announce, view }
}

const listeners = (socket: Socket | null) =>
  EVENTS.map((type) => socket?.listeners(type).length ?? -1)

describe('realtime bound to the session lifecycle', () => {
  it('keeps exactly one set of listeners across boot, login, logout and a user switch', async () => {
    const { session, sockets, created } = setup()
    await session.start()
    await eventually(() => sockets.current()?.connected === true)
    expect(listeners(sockets.current())).toEqual([1, 1, 1])

    await session.login({ email: ana.email, password: ana.password })
    await eventually(() => sockets.current()?.connected === true)
    await session.logout()
    await eventually(() => sockets.current()?.connected === true)
    await session.login({ email: bia.email, password: bia.password })
    await eventually(() => sockets.current()?.connected === true)
    await session.login({ email: ana.email, password: ana.password })
    await eventually(() => sockets.current()?.connected === true)

    expect(created.length).toBeGreaterThanOrEqual(5)
    expect(listeners(sockets.current())).toEqual([1, 1, 1])
    const previous = created.filter((socket) => socket !== sockets.current())
    for (const socket of previous) expect(listeners(socket)).toEqual([0, 0, 0])
    // Todo socket antigo foi fechado no servidor: só o atual segue conectado.
    await eventually(() => app.socket.size() === 1)
  })

  it('applies a private event to its owner only, never after logout or for another user', async () => {
    const { session, sockets, announce } = setup()
    await session.start()
    await session.login({ email: ana.email, password: ana.password })
    await eventually(() => sockets.current()?.connected === true)

    app.socket.emit(orderUpdatedEvent({ userId: ana.id, orderId: 'ord_ana_1' }))
    await eventually(() => announce.mock.calls.length === 1)

    await session.logout()
    await eventually(() => sockets.current()?.connected === true)
    app.socket.emit(orderUpdatedEvent({ userId: ana.id, orderId: 'ord_ana_2' }))
    await session.login({ email: bia.email, password: bia.password })
    await eventually(() => sockets.current()?.connected === true)
    app.socket.emit(orderUpdatedEvent({ userId: ana.id, orderId: 'ord_ana_3' }))
    app.socket.emit(orderUpdatedEvent({ userId: bia.id, orderId: 'ord_bia_1' }))
    await eventually(() => announce.mock.calls.length === 2)
    await settle()

    expect(announce.mock.calls.map(([announcement]) => announcement.id)).toEqual([
      'order:ord_ana_1:declined',
      'order:ord_bia_1:declined',
    ])
  })
})
