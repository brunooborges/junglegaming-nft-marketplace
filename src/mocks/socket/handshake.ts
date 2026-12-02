/**
 * Pacotes que o cliente Socket.IO envia pelo WebSocket (engine.io v4 + socket.io v5). A binding
 * `@mswjs/socket.io-binding` já responde ao handshake do engine.io (`0{...}`) e ao `40`, mas NÃO
 * expõe o `auth` do pacote CONNECT; por isso o servidor mock lê o texto bruto (contracts §6).
 */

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

/**
 * `40` + `auth` JSON (namespace `/`). Token ausente, vazio ou ilegível → visitante (`token: null`).
 * Só o namespace `/` é atendido: `40/outro,...` é ignorado.
 */
export function parseClientPacket(data: unknown): ClientPacket {
  if (typeof data !== 'string') return { kind: 'other' }
  if (data === DISCONNECT_PACKET) return { kind: 'disconnect' }
  if (!data.startsWith(CONNECT_PREFIX)) return { kind: 'other' }
  const rest = data.slice(CONNECT_PREFIX.length)
  if (rest.startsWith('/')) return { kind: 'other' }
  return { kind: 'connect', token: tokenOf(rest) }
}
