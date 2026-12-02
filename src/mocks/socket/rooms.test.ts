import { describe, expect, it, vi } from 'vitest'
import type { AppEvent } from '@/contracts'
import { createRooms, type SocketPeer } from './rooms'

const SESSIONS: Record<string, string> = { tok_a: 'usr_a', tok_b: 'usr_b' }
const userOf = (token: string | null): string | null =>
  token === null ? null : (SESSIONS[token] ?? null)

function peer(
  id: string,
  token: string | null,
): SocketPeer & {
  sent: { type: string; event: AppEvent }[]
} {
  const sent: { type: string; event: AppEvent }[] = []
  return {
    id,
    token,
    sent,
    send: (type, event) => {
      sent.push({ type, event })
    },
    close: vi.fn(),
  }
}

const event = (userId: string | null, type = 'nft.updated'): AppEvent =>
  ({ eventId: 'e', type, userId }) as unknown as AppEvent

describe('rooms', () => {
  it('delivers public events to every peer, guests included', () => {
    const rooms = createRooms(userOf)
    const guest = peer('1', null)
    const ana = peer('2', 'tok_a')
    rooms.join(guest)
    rooms.join(ana)

    const delivered = rooms.deliver(event(null))

    expect(delivered).toBe(2)
    expect(guest.sent).toHaveLength(1)
    expect(ana.sent).toHaveLength(1)
  })

  it('sends the event under its type as the Socket.IO event name', () => {
    const rooms = createRooms(userOf)
    const ana = peer('1', 'tok_a')
    rooms.join(ana)

    rooms.deliver(event('usr_a', 'order.updated'))

    expect(ana.sent[0]?.type).toBe('order.updated')
  })

  it('delivers private events only to the owner sockets (several tabs included)', () => {
    const rooms = createRooms(userOf)
    const anaTab1 = peer('1', 'tok_a')
    const anaTab2 = peer('2', 'tok_a')
    const bia = peer('3', 'tok_b')
    const guest = peer('4', null)
    for (const p of [anaTab1, anaTab2, bia, guest]) rooms.join(p)

    const delivered = rooms.deliver(event('usr_a', 'order.updated'))

    expect(delivered).toBe(2)
    expect(anaTab1.sent).toHaveLength(1)
    expect(anaTab2.sent).toHaveLength(1)
    expect(bia.sent).toHaveLength(0)
    expect(guest.sent).toHaveLength(0)
  })

  it('treats a peer whose session is no longer valid as a guest', () => {
    const sessions = new Map([['tok_a', 'usr_a']])
    const rooms = createRooms((token) => (token === null ? null : (sessions.get(token) ?? null)))
    const ana = peer('1', 'tok_a')
    rooms.join(ana)

    sessions.delete('tok_a')
    rooms.deliver(event('usr_a', 'order.updated'))
    rooms.deliver(event(null))

    expect(ana.sent.map((entry) => entry.type)).toEqual(['nft.updated'])
  })

  it('stops delivering to a peer that left and reports the size', () => {
    const rooms = createRooms(userOf)
    const ana = peer('1', 'tok_a')
    rooms.join(ana)
    expect(rooms.size()).toBe(1)

    rooms.leave(ana)

    expect(rooms.size()).toBe(0)
    expect(rooms.deliver(event(null))).toBe(0)
    expect(ana.sent).toHaveLength(0)
  })

  it('closes every peer with the given code and reason', () => {
    const rooms = createRooms(userOf)
    const first = peer('1', null)
    const second = peer('2', 'tok_b')
    rooms.join(first)
    rooms.join(second)

    rooms.closeAll(1001, 'bye')

    expect(first.close).toHaveBeenCalledWith(1001, 'bye')
    expect(second.close).toHaveBeenCalledWith(1001, 'bye')
  })

  it('keeps delivering to the others when one peer throws on send', () => {
    const rooms = createRooms(userOf)
    const broken = peer('1', null)
    broken.send = () => {
      throw new Error('socket fechado')
    }
    const healthy = peer('2', null)
    rooms.join(broken)
    rooms.join(healthy)
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const delivered = rooms.deliver(event(null))

    expect(delivered).toBe(1)
    expect(healthy.sent).toHaveLength(1)
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('keeps closing the others when one peer throws on close', () => {
    const rooms = createRooms(userOf)
    const broken = peer('1', null)
    broken.close = () => {
      throw new Error('socket já fechado')
    }
    const healthy = peer('2', null)
    rooms.join(broken)
    rooms.join(healthy)
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    rooms.closeAll(1001, 'bye')

    expect(healthy.close).toHaveBeenCalledWith(1001, 'bye')
    expect(spy).toHaveBeenCalled()
    expect(rooms.size()).toBe(0)
    spy.mockRestore()
  })
})
