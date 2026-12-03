import { afterEach, expect, vi } from 'vitest'
import { io, type Socket } from 'socket.io-client'
import { EventSchema, type AppEvent } from '@/contracts'

export interface RecordedEvent {
  type: string

  payload: unknown
}

export interface TestSocket {
  socket: Socket
  events: RecordedEvent[]

  of: (type: AppEvent['type']) => AppEvent[]

  connects: () => number
  disconnectReasons: string[]
}

export interface ConnectOptions {
  token?: string | null
  reconnection?: boolean

  reconnectionDelay?: number
}

const FAST_RECONNECT_MS = 25
const open = new Set<Socket>()

afterEach(() => {
  for (const socket of open) socket.close()
  open.clear()
})

export async function connectSocket(options: ConnectOptions = {}): Promise<TestSocket> {
  const { token = null, reconnection = true, reconnectionDelay = FAST_RECONNECT_MS } = options
  const socket = io(window.location.origin, {
    transports: ['websocket'],
    auth: token === null ? {} : { token },
    reconnection,
    reconnectionDelay,
    reconnectionDelayMax: reconnectionDelay,
    randomizationFactor: 0,
  })
  open.add(socket)

  let connectCount = 0
  const events: RecordedEvent[] = []
  const disconnectReasons: string[] = []
  socket.onAny((type: string, payload: unknown) => {
    events.push({ type, payload })
  })
  socket.on('connect', () => {
    connectCount += 1
  })
  socket.on('disconnect', (reason) => {
    disconnectReasons.push(reason)
  })

  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('connect_error', reject)
  })

  return {
    socket,
    events,
    disconnectReasons,
    connects: () => connectCount,
    of: (type) =>
      events
        .filter((entry) => entry.type === type)
        .map((entry) => EventSchema.parse(entry.payload)),
  }
}

export function eventually(predicate: () => boolean, timeout = 2000): Promise<void> {
  return vi.waitFor(
    () => {
      expect(predicate()).toBe(true)
    },
    { timeout, interval: 10 },
  )
}

export function settle(ms = 60): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
