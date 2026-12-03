import { io, type Socket } from 'socket.io-client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EventSchema, type AppEvent } from '@/contracts'
import { setupMockServer } from '@/mocks/test/server'
import { eventually, settle } from '@/mocks/test/socket-client'
import { createSocketManager, type SocketFactory, type SocketManager } from './socket'

const { app, identity } = setupMockServer()

const managers: SocketManager[] = []
function manager(options?: Parameters<typeof createSocketManager>[0]): SocketManager {
  const created = createSocketManager({ url: window.location.origin, ...options })
  managers.push(created)
  return created
}

afterEach(() => {
  for (const created of managers.splice(0)) created.disconnect()
})

function whenConnected(socket: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (socket.connected) {
      resolve()
      return
    }
    socket.once('connect', resolve)
    socket.once('connect_error', reject)
  })
}

function privateOrderEvent(userId: string): AppEvent {
  return EventSchema.parse({
    eventId: '0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d',
    type: 'order.updated',
    resource: { kind: 'order', id: 'ord_x' },
    version: 2,
    occurredAt: '2026-06-01T12:00:00.000Z',
    userId,
    payload: {
      status: 'declined',
      updatedAt: '2026-06-01T12:00:00.000Z',
      declineReason: 'insufficient_funds',
      receipt: null,
    },
  })
}

describe('createSocketManager', () => {
  it('starts without a socket', () => {
    const sockets = manager()

    expect(sockets.current()).toBeNull()
    expect(sockets.generation()).toBe(0)
  })

  it('connects as a guest (empty auth) over websocket only', async () => {
    const factory = vi.fn<SocketFactory>(io)
    const sockets = manager({ factory })

    const socket = sockets.connect(null)
    await whenConnected(socket)

    expect(factory).toHaveBeenCalledTimes(1)
    expect(factory.mock.calls[0]?.[0]).toBe(window.location.origin)
    expect(factory.mock.calls[0]?.[1]).toMatchObject({
      path: '/socket.io',
      transports: ['websocket'],
      auth: {},
    })
    expect(sockets.current()).toBe(socket)
  })

  it('sends the token in the handshake auth', () => {
    const factory = vi.fn<SocketFactory>(io)
    const sockets = manager({ factory })

    sockets.connect('tok_a')

    expect(factory.mock.calls[0]?.[1]).toMatchObject({ auth: { token: 'tok_a' } })
  })

  it('closes the previous socket and removes its listeners when reconnecting', async () => {
    const sockets = manager()
    const first = sockets.connect(identity.loginAs('a'))
    await whenConnected(first)
    const handler = vi.fn()
    first.on('order.updated', handler)

    const second = sockets.connect(identity.loginAs('b'))

    expect(second).not.toBe(first)
    expect(first.active).toBe(false)
    expect(first.hasListeners('order.updated')).toBe(false)
    expect(sockets.current()).toBe(second)
  })

  it('increments the generation on every connect and disconnect and notifies subscribers', () => {
    const sockets = manager()
    const seen: { id: string | undefined; generation: number; hasSocket: boolean }[] = []
    const unsubscribe = sockets.subscribe((socket, generation) => {
      seen.push({ id: socket?.id, generation, hasSocket: socket !== null })
    })

    sockets.connect(null)
    sockets.connect('tok')
    sockets.disconnect()
    unsubscribe()
    sockets.connect(null)

    expect(seen.map((entry) => entry.generation)).toEqual([1, 2, 3])
    expect(seen.map((entry) => entry.hasSocket)).toEqual([true, true, false])
    expect(sockets.generation()).toBe(4)
  })

  it('disconnect closes the socket and leaves none current', async () => {
    const sockets = manager()
    const socket = sockets.connect(null)
    await whenConnected(socket)

    sockets.disconnect()

    expect(socket.active).toBe(false)
    expect(sockets.current()).toBeNull()
  })

  it('leaves no half-open connection on the server when it closes in the same tick it opened', async () => {
    const sockets = manager()

    for (let attempt = 0; attempt < 3; attempt += 1) {
      sockets.connect(null)
      sockets.disconnect()
    }
    await settle()

    expect(app.socket.size()).toBe(0)
  })

  it('opens its WebSocket through the CURRENT global, not the one that existed at import time', () => {
    const opened: string[] = []
    class SpySocket extends EventTarget {
      constructor(url: string | URL) {
        super()
        opened.push(String(url))
      }
      close(): void {
        opened.length = 0
      }
    }
    vi.stubGlobal('WebSocket', SpySocket)
    const sockets = createSocketManager({ url: 'http://localhost:3000' })

    try {
      sockets.connect(null)
      expect(opened).toHaveLength(1)
      expect(opened[0]).toMatch(/^ws:\/\/localhost:3000\/socket\.io\/\?.*transport=websocket/)
    } finally {
      sockets.disconnect()
      vi.unstubAllGlobals()
    }
  })

  it('waits for whenReady before opening the connection', async () => {
    const factory = vi.fn<SocketFactory>(io)
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const sockets = manager({ factory, whenReady: () => gate })

    const socket = sockets.connect(null)

    expect(factory.mock.calls[0]?.[1]).toMatchObject({ autoConnect: false })
    expect(socket.active).toBe(false)

    release()
    await whenConnected(socket)

    expect(socket.connected).toBe(true)
  })

  it('does not open a socket that was replaced before whenReady settled', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const sockets = manager({ whenReady: () => gate })

    const first = sockets.connect(null)
    const second = sockets.connect(null)
    release()
    await whenConnected(second)

    expect(first.active).toBe(false)
  })

  it('does nothing visible when disconnect is called without a socket', () => {
    const sockets = manager()
    const listener = vi.fn()
    sockets.subscribe(listener)

    sockets.disconnect()

    expect(listener).not.toHaveBeenCalled()
    expect(sockets.generation()).toBe(0)
  })

  it('keeps notifying the other subscribers when one throws', () => {
    const sockets = manager()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const ok = vi.fn()
    sockets.subscribe(() => {
      throw new Error('boom')
    })
    sockets.subscribe(ok)

    sockets.connect(null)

    expect(ok).toHaveBeenCalledTimes(1)
    error.mockRestore()
  })

  describe('token scope (the token only goes to our own origins)', () => {
    function authSentTo(
      url: string,
      token: string | null,
      extra: Partial<Parameters<typeof createSocketManager>[0]> = {},
    ) {
      const factory = vi.fn<SocketFactory>(io)
      const sockets = manager({ factory, url, ...extra })
      sockets.connect(token)
      return factory.mock.calls[0]?.[1]
    }

    it('sends the token to the page origin', () => {
      expect(authSentTo(window.location.origin, 'tok_a')).toMatchObject({
        auth: { token: 'tok_a' },
      })
    })

    it('sends the token to the API origin', () => {
      const options = authSentTo('https://api.kurio.test', 'tok_a', {
        trustedOrigins: [window.location.origin, 'https://api.kurio.test'],
      })

      expect(options).toMatchObject({ auth: { token: 'tok_a' } })
    })

    it('connects as a guest, without the token, to a foreign origin', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

      const options = authSentTo('https://evil.example', 'tok_a')

      expect(options?.auth).toEqual({})
      expect(warn).toHaveBeenCalled()
      warn.mockRestore()
    })

    it.each(['http://[bad', 'ws://evil.example', 'https://localhost.evil.example'])(
      'never attaches the token to %s',
      (url) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

        expect(authSentTo(url, 'tok_a')?.auth).toEqual({})
        warn.mockRestore()
      },
    )
  })

  describe('user isolation (ARCHITECTURE §11)', () => {
    it('delivers a private event to its owner', async () => {
      const sockets = manager()
      const socket = sockets.connect(identity.loginAs('a'))
      const received: unknown[] = []
      socket.on('order.updated', (payload: unknown) => received.push(payload))
      await whenConnected(socket)

      app.socket.emit(privateOrderEvent('usr_a'))

      await eventually(() => received.length === 1)
    })

    it('does not deliver the previous user private events after reconnecting as another user', async () => {
      const sockets = manager()
      const first = sockets.connect(identity.loginAs('a'))
      await whenConnected(first)
      const second = sockets.connect(identity.loginAs('b'))
      const receivedByB: unknown[] = []
      second.on('order.updated', (payload: unknown) => receivedByB.push(payload))
      const receivedByOldA: unknown[] = []
      first.on('order.updated', (payload: unknown) => receivedByOldA.push(payload))
      await whenConnected(second)

      app.socket.emit(privateOrderEvent('usr_a'))
      await settle()

      expect(receivedByB).toHaveLength(0)
      expect(receivedByOldA).toHaveLength(0)
    })

    it('reconnecting as a guest stops private events (logout)', async () => {
      const sockets = manager()
      await whenConnected(sockets.connect(identity.loginAs('a')))
      const guest = sockets.connect(null)
      const received: unknown[] = []
      guest.on('order.updated', (payload: unknown) => received.push(payload))
      await whenConnected(guest)

      app.socket.emit(privateOrderEvent('usr_a'))
      await settle()

      expect(received).toHaveLength(0)
    })
  })
})
