import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * Servidor WebSocket mínimo de eco (RFC 6455), só com `node:http`: o pacote `ws` está aliasado nos
 * testes (ver `src/test/ws-global.ts`) e não se adicionam dependências. Responde ao upgrade
 * ecoando o subprotocolo pedido e devolve cada mensagem de texto como `echo:<texto>`.
 * Só testes importam este arquivo (excluído da cobertura).
 */

const ACCEPT_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const OP_TEXT = 0x1
const OP_CLOSE = 0x8
const MAX_SHORT_PAYLOAD = 125

export interface EchoServer {
  url: string
  close: () => Promise<void>
}

function encodeText(text: string): Buffer {
  const payload = Buffer.from(text)
  if (payload.length > MAX_SHORT_PAYLOAD) throw new Error('mensagem longa demais para o eco')
  return Buffer.concat([Buffer.from([0x80 | OP_TEXT, payload.length]), payload])
}

/** Primeiro quadro (mascarado, pequeno) de um chunk: `{ opcode, text }`. */
function decodeFrame(chunk: Buffer): { opcode: number; text: string } {
  const opcode = (chunk[0] ?? 0) & 0x0f
  const length = (chunk[1] ?? 0) & 0x7f
  const mask = chunk.subarray(2, 6)
  const data = Buffer.from(chunk.subarray(6, 6 + length))
  for (let index = 0; index < data.length; index += 1) {
    data[index] = (data[index] ?? 0) ^ (mask[index % 4] ?? 0)
  }
  return { opcode, text: data.toString('utf8') }
}

export async function startEchoServer(): Promise<EchoServer> {
  const server: Server = createServer()
  server.on('upgrade', (request, socket) => {
    const key = String(request.headers['sec-websocket-key'])
    const accept = createHash('sha1')
      .update(key + ACCEPT_GUID)
      .digest('base64')
    const protocol = request.headers['sec-websocket-protocol']
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        ...(typeof protocol === 'string' ? [`Sec-WebSocket-Protocol: ${protocol}`] : []),
        '',
        '',
      ].join('\r\n'),
    )
    socket.on('data', (chunk: Buffer) => {
      const frame = decodeFrame(chunk)
      if (frame.opcode === OP_CLOSE) socket.end(Buffer.from([0x80 | OP_CLOSE, 0]))
      else socket.write(encodeText(`echo:${frame.text}`))
    })
    socket.on('error', () => undefined)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `ws://127.0.0.1:${String(port)}/hmr`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => {
          resolve()
        })
      }),
  }
}
