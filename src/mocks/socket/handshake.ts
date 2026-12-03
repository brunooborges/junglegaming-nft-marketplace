export type ClientPacket =
  { kind: 'connect'; token: string | null } | { kind: 'disconnect' } | { kind: 'other' }

const CONNECT_PREFIX = '40'
const DISCONNECT_PACKET = '41'

function tokenOf(authJson: string): string | null {
  if (authJson === '') return null
  try {
    const auth: unknown = JSON.parse(authJson)
    if (typeof auth !== 'object' || auth === null || !('token' in auth)) return null
    return typeof auth.token === 'string' && auth.token !== '' ? auth.token : null
  } catch {
    return null
  }
}

export function parseClientPacket(data: unknown): ClientPacket {
  if (typeof data !== 'string') return { kind: 'other' }
  if (data === DISCONNECT_PACKET) return { kind: 'disconnect' }
  if (!data.startsWith(CONNECT_PREFIX)) return { kind: 'other' }
  const rest = data.slice(CONNECT_PREFIX.length)
  if (rest.startsWith('/')) return { kind: 'other' }
  return { kind: 'connect', token: tokenOf(rest) }
}
