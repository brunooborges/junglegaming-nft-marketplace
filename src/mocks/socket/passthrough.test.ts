// @vitest-environment node
import { expect, it } from 'vitest'
import { setupMockServer } from '@/mocks/test/server'
import { startEchoServer } from '@/mocks/test/ws-echo-server'

/**
 * Ambiente `node`: o `fetch`/WebSocket do undici que o MSW usa em `server.connect()` dispara
 * `Event` nativos, que o `Event` do jsdom rejeita. O servidor mock só vê o `WebSocket` global.
 */

const { app } = setupMockServer()

it('relays WebSockets that are not Socket.IO (e.g. Vite HMR) to the real server untouched', async () => {
  const echo = await startEchoServer()
  try {
    const socket = new WebSocket(echo.url, 'vite-hmr')
    const reply = new Promise<string>((resolve) => {
      socket.addEventListener('message', (event) => {
        resolve(String(event.data))
      })
    })
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener('open', () => {
        resolve()
      })
      socket.addEventListener('error', () => {
        reject(new Error('o WebSocket de passagem não abriu'))
      })
    })

    socket.send('ping-hmr')

    expect(await reply).toBe('echo:ping-hmr')
    expect(socket.protocol).toBe('vite-hmr')
    expect(app.socket.size()).toBe(0)
    socket.close()
  } finally {
    await echo.close()
  }
})
