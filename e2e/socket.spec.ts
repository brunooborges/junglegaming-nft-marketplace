import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures/mock'

/**
 * Transporte Socket.IO do servidor mock, no build de demonstração: um `socket.io-client`
 * REAL (bundle UMD do pacote, injetado na página) conecta ao `ws.link` do MSW e recebe os eventos
 * emitidos pelas mutações do DB. A camada de tempo real do app é coberta por `realtime.spec.ts`; aqui só se prova o
 * transporte. Só o projeto desktop roda (ver `MOCK_ONLY_SPECS` em playwright.config.ts).
 */

const CLIENT_BUNDLE = path.join(process.cwd(), 'node_modules/socket.io-client/dist/socket.io.js')
const BLOCK_MS = 1500

interface ProbeEvent {
  type: string
  payload: { eventId: string; version: number; payload: { editions: { price: string | null }[] } }
}
/** Só a parte do cliente Socket.IO (bundle UMD) que o spec usa. */
interface BrowserSocket {
  onAny: (listener: (type: string, payload: ProbeEvent['payload']) => void) => void
  on: (event: string, listener: (arg: never) => void) => void
  once: (event: string, listener: (arg: never) => void) => void
}
interface Probe {
  events: ProbeEvent[]
  connects: number
  disconnects: string[]
}

/** Carrega o cliente real e conecta com `transports: ['websocket']`, como o app fará (§6). */
async function openSocket(page: Page): Promise<void> {
  await page.addScriptTag({ path: CLIENT_BUNDLE })
  await page.evaluate(async () => {
    const win = window as unknown as {
      io: (url: string, options: object) => BrowserSocket
      __probe: Probe
    }
    const probe: Probe = { events: [], connects: 0, disconnects: [] }
    win.__probe = probe
    const socket = win.io(window.location.origin, {
      path: '/socket.io',
      transports: ['websocket'],
      reconnectionDelay: 100,
      reconnectionDelayMax: 100,
      randomizationFactor: 0,
    })
    socket.onAny((type: string, payload: ProbeEvent['payload']) => {
      probe.events.push({ type, payload })
    })
    socket.on('connect', () => {
      probe.connects += 1
    })
    socket.on('disconnect', (reason: string) => {
      probe.disconnects.push(reason)
    })
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => {
        resolve()
      })
      socket.once('connect_error', (error: Error) => {
        reject(error)
      })
    })
  })
}

const probe = (page: Page): Promise<Probe> =>
  page.evaluate(() => (window as unknown as { __probe: Probe }).__probe)

test.describe('Socket.IO mock (cliente real, build de demo)', () => {
  test('nft.updated chega com a versão do REST depois de MOCK-4', async ({ page, mock }) => {
    await openSocket(page)

    const detail = await mock.patchNft('nft_001', [{ id: 'nft_001-1of1', price: '9.99' }])

    await expect
      .poll(async () => (await probe(page)).events.map((event) => event.type))
      .toEqual(['nft.updated'])
    const [event] = (await probe(page)).events
    expect(event?.payload.version).toBe(detail.version)
    expect(event?.payload.payload.editions[0]?.price).toBe('9.99')
  })

  test('duplicate-last mantém o eventId e stale entrega version - 1 com eventId novo', async ({
    page,
    mock,
  }) => {
    await openSocket(page)
    await mock.patchNft('nft_001', [{ id: 'nft_001-1of1', price: '9.99' }])
    await expect.poll(async () => (await probe(page)).events.length).toBe(1)

    await mock.duplicateLast()
    await mock.staleNft('nft_001')

    await expect.poll(async () => (await probe(page)).events.length).toBe(3)
    const [fresh, duplicate, stale] = (await probe(page)).events
    expect(duplicate?.payload.eventId).toBe(fresh?.payload.eventId)
    expect(stale?.payload.eventId).not.toBe(fresh?.payload.eventId)
    expect(stale?.payload.version).toBe((fresh?.payload.version ?? 0) - 1)
    expect(stale?.payload.payload.editions[0]?.price).toBe('4.20')
  })

  test('desconexão forçada: o cliente reconecta só depois de blockReconnectMs', async ({
    page,
    mock,
  }) => {
    await openSocket(page)
    const closedAt = Date.now()

    await mock.disconnectSockets(BLOCK_MS)

    await expect.poll(async () => (await probe(page)).disconnects).toEqual(['transport close'])
    expect((await probe(page)).connects).toBe(1)
    await expect.poll(async () => (await probe(page)).connects, { timeout: 10_000 }).toBe(2)
    expect(Date.now() - closedAt).toBeGreaterThanOrEqual(BLOCK_MS - 100)
  })

  test('offline derruba o socket e recusa a reconexão até o cenário sair', async ({
    page,
    mock,
  }) => {
    await openSocket(page)

    await mock.setScenarios(['offline'])
    await expect.poll(async () => (await probe(page)).disconnects).toEqual(['transport close'])
    await page.waitForTimeout(600)
    expect((await probe(page)).connects).toBe(1)

    await mock.setScenarios([])
    await expect.poll(async () => (await probe(page)).connects, { timeout: 10_000 }).toBe(2)
  })

  test('reset fecha os sockets', async ({ page, mock }) => {
    await openSocket(page)

    await mock.reset()

    await expect.poll(async () => (await probe(page)).disconnects).toEqual(['transport close'])
    await expect.poll(async () => (await probe(page)).connects, { timeout: 10_000 }).toBe(2)
  })
})
