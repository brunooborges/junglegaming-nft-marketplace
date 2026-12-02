import { describe, expect, it } from 'vitest'
import { parseClientPacket } from './handshake'

describe('parseClientPacket', () => {
  it('reads the token from the CONNECT packet auth payload', () => {
    expect(parseClientPacket('40{"token":"tok_123"}')).toEqual({
      kind: 'connect',
      token: 'tok_123',
    })
  })

  it.each([
    ['no auth payload', '40'],
    ['empty auth object', '40{}'],
    ['non-string token', '40{"token":42}'],
    ['empty token', '40{"token":""}'],
    ['malformed JSON', '40{token'],
    ['non-object auth', '40"abc"'],
    ['null auth', '40null'],
  ])('connects as a guest (token null) for %s', (_label, packet) => {
    expect(parseClientPacket(packet)).toEqual({ kind: 'connect', token: null })
  })

  it('recognises the namespace DISCONNECT packet', () => {
    expect(parseClientPacket('41')).toEqual({ kind: 'disconnect' })
  })

  it('ignores engine pongs, events and binary frames', () => {
    expect(parseClientPacket('3')).toEqual({ kind: 'other' })
    expect(parseClientPacket('42["hello",1]')).toEqual({ kind: 'other' })
    expect(parseClientPacket(new Uint8Array([1, 2]).buffer)).toEqual({ kind: 'other' })
  })

  it('ignores CONNECT for a custom namespace (only "/" is served)', () => {
    expect(parseClientPacket('40/admin,{"token":"x"}')).toEqual({ kind: 'other' })
  })
})
