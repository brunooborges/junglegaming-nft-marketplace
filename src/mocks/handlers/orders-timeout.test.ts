import { delay } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { CartSchema, QuoteSchema, WalletConnectionSchema } from '@/contracts'
import { http, request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'

vi.mock('msw', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, delay: vi.fn(() => Promise.resolve()) }
})

const { app, identity } = setupMockServer()
const KEY = '8d1c2b6e-4b1a-4c52-9f0e-6a7b8c9d0e1f'
const collector = {
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  profileName: 'Ana R.',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  referralCode: 'KURIO-2026',
}

describe('timeout-after-create', () => {
  it('creates the order first, answers 15 000 ms later and replays after the normal 200 ms', async () => {
    identity.loginAs('a')
    await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: 'nft_001', editionId: 'nft_001-1of10', quantity: 1 },
    })
    const wallet = { kind: 'saved', walletId: 'wal_a_primary' }
    const connection = await request(WalletConnectionSchema, {
      method: 'POST',
      url: '/wallet-connections',
      data: { wallet },
    })
    const quote = await request(QuoteSchema, { method: 'POST', url: '/quotes', data: { wallet } })
    const body = {
      quoteId: quote.id,
      wallet,
      connectionId: connection.id,
      network: 'ethereum',
      collector,
    }
    app.control.setScenarios(['timeout-after-create'])
    app.options.latency = 'real'
    const delays: { ms: number; orders: number }[] = []
    vi.mocked(delay).mockImplementation((ms) => {
      delays.push({ ms: Number(ms), orders: Object.keys(app.db.read().orders).length })
      return Promise.resolve()
    })

    const first = await http.post('/orders', body, { headers: { 'Idempotency-Key': KEY } })
    const replay = await http.post('/orders', body, { headers: { 'Idempotency-Key': KEY } })

    expect([first.status, replay.status]).toEqual([201, 200])
    expect(delays).toEqual([
      { ms: 200, orders: 1 },
      { ms: 15_000, orders: 2 },
      { ms: 200, orders: 2 },
    ])
  })
})
