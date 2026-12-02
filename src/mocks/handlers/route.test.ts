import { afterEach, describe, expect, it, vi } from 'vitest'
import { NftDetailSchema, NftListPageSchema } from '@/contracts'
import { request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()
const API = 'http://localhost:3000/api'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  app.options.latency = 'none'
})

describe('route wrapper', () => {
  it('generates a request id when the client sends none and echoes it', async () => {
    const response = await fetch(`${API}/nfts/nft_001`)

    expect(response.headers.get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/)
    const sent = await fetch(`${API}/nfts/nft_999`, { headers: { 'X-Request-Id': 'abc-123' } })
    expect(sent.headers.get('X-Request-Id')).toBe('abc-123')
    expect(((await sent.json()) as { error: { requestId: string } }).error.requestId).toBe(
      'abc-123',
    )
  })

  it('sends Retry-After in seconds on 503 and retryAfterMs in the body', async () => {
    app.control.setScenarios(['http-503'])

    const response = await fetch(`${API}/nfts`)
    const body = (await response.json()) as {
      error: { code: string; retryAfterMs: number; status: number }
    }

    expect(response.status).toBe(503)
    expect(response.headers.get('Retry-After')).toBe('1')
    expect(body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      retryAfterMs: 1000,
      status: 503,
    })
  })

  it('turns an unexpected throw in a handler into 500 INTERNAL_ERROR without leaking details', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(app.db, 'read').mockImplementation(() => {
      throw new Error('segredo interno')
    })

    await expect(request(NftDetailSchema, { url: '/nfts/nft_001' })).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: expect.not.stringContaining('segredo') as unknown,
    })
    expect(error).toHaveBeenCalled()
  })

  it('logs a failing upkeep and still serves the request', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(app, 'upkeep').mockImplementationOnce(() => {
      throw new Error('liquidação quebrou')
    })

    expect((await fetch(`${API}/nfts/nft_001`)).status).toBe(200)
    expect(error).toHaveBeenCalledWith(expect.stringContaining('manutenção'), expect.any(Error))
  })

  it('does not run the lazy upkeep for /__mock control routes', async () => {
    const upkeep = vi.spyOn(app, 'upkeep')

    expect((await fetch(`${API}/__mock/state`)).status).toBe(200)
    expect(upkeep).not.toHaveBeenCalled()
    await fetch(`${API}/nfts/nft_001`)
    expect(upkeep).toHaveBeenCalledTimes(1)
  })

  it('refuses to send a body that violates the contract (DEV/test validation)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    app.db.transaction((draft) => {
      ;(draft.nfts.nft_001 as unknown as { tokenId: number }).tokenId = 5
    })

    await expect(request(NftDetailSchema, { url: '/nfts/nft_001' })).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    })
    expect(error).toHaveBeenCalled()
  })

  it('waits for the scenario latency before answering when latency is real', async () => {
    app.options.latency = 'real'
    app.control.setScenarios(['slow'])
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let done = false

    const pending = fetch(`${API}/nfts`).then((response) => {
      done = true
      return response
    })
    await vi.advanceTimersByTimeAsync(2699)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect((await pending).status).toBe(200)
  })
})

describe('offline scenario', () => {
  it('fails every REST call as a network error but keeps /__mock reachable', async () => {
    app.control.setScenarios(['offline'])

    await expect(request(NftListPageSchema, { url: '/nfts' })).rejects.toMatchObject({
      kind: 'network',
      code: 'NETWORK_ERROR',
    })
    await expect(request(NftListPageSchema, { url: '/rota-desconhecida' })).rejects.toMatchObject({
      kind: 'network',
    })
    expect((await fetch(`${API}/__mock/state`)).status).toBe(200)
  })

  it('recovers after leaving the scenario', async () => {
    app.control.setScenarios(['offline'])
    app.control.setScenarios([])

    expect((await request(NftListPageSchema, { url: '/nfts' })).total).toBe(64)
  })
})

describe('scenario behaviors observable over HTTP', () => {
  it('http-500 only breaks GET /nfts', async () => {
    app.control.setScenarios(['http-500'])

    await expect(request(NftListPageSchema, { url: '/nfts' })).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    })
    expect((await request(NftDetailSchema, { url: '/nfts/nft_001' })).id).toBe('nft_001')
  })

  it('flaky-then-ok answers 503 three times, then succeeds', async () => {
    app.control.setScenarios(['flaky-then-ok'])
    const statuses: number[] = []
    for (let i = 0; i < 5; i += 1) statuses.push((await fetch(`${API}/nfts`)).status)

    expect(statuses).toEqual([503, 503, 503, 200, 200])
  })

  it('the same scenario list reproduces the same behavior after a reset', async () => {
    const run = async () => {
      app.control.reset(['flaky-then-ok'])
      const out: number[] = []
      for (let i = 0; i < 4; i += 1) out.push((await fetch(`${API}/nfts`)).status)
      return out
    }

    expect(await run()).toEqual(await run())
  })
})

describe('lookups use own keys only (prototype names are not records)', () => {
  const headers = (): Record<string, string> => ({
    Authorization: `Bearer ${identity.token() ?? ''}`,
    'Content-Type': 'application/json',
  })
  const codeOf = async (response: Response): Promise<string> =>
    ((await response.json()) as { error: { code: string } }).error.code

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'answers 404 NFT_NOT_FOUND for /nfts/%s and its related route',
    async (id) => {
      const detail = await fetch(`${API}/nfts/${id}`)
      const related = await fetch(`${API}/nfts/${id}/related`)

      expect([detail.status, await codeOf(detail)]).toEqual([404, 'NFT_NOT_FOUND'])
      expect([related.status, await codeOf(related)]).toEqual([404, 'NFT_NOT_FOUND'])
    },
  )

  it('answers 404 for prototype names as order, connection and favorite ids', async () => {
    identity.loginAs('a')

    const order = await fetch(`${API}/orders/constructor`, { headers: headers() })
    const connection = await fetch(`${API}/wallet-connections/__proto__`, { headers: headers() })
    const favorite = await fetch(`${API}/me/favorites/constructor`, {
      method: 'PUT',
      headers: headers(),
    })

    expect([order.status, await codeOf(order)]).toEqual([404, 'ORDER_NOT_FOUND'])
    expect([connection.status, await codeOf(connection)]).toEqual([404, 'CONNECTION_NOT_FOUND'])
    expect([favorite.status, await codeOf(favorite)]).toEqual([404, 'NFT_NOT_FOUND'])
  })

  it('answers 404 QUOTE_NOT_FOUND for a prototype name as quoteId', async () => {
    identity.loginAs('a')
    const body = {
      quoteId: 'constructor',
      wallet: { kind: 'saved', walletId: 'wal_a_primary' },
      connectionId: 'wc_x',
      network: 'ethereum',
      collector: {
        displayName: 'Ana Ribeiro',
        username: 'anaribeiro',
        profileName: 'Ana R.',
        email: 'ana@kurio.test',
        ensName: 'ana.eth',
        referralCode: 'KURIO-2026',
      },
    }

    const response = await fetch(`${API}/orders`, {
      method: 'POST',
      headers: { ...headers(), 'Idempotency-Key': '8d1c2b6e-4b1a-4c52-9f0e-6a7b8c9d0e1f' },
      body: JSON.stringify(body),
    })

    expect([response.status, await codeOf(response)]).toEqual([404, 'QUOTE_NOT_FOUND'])
  })

  it('does not treat a prototype name as a session token or wallet id', async () => {
    const session = await fetch(`${API}/auth/session`, {
      headers: { Authorization: 'Bearer constructor' },
    })
    expect([session.status, await codeOf(session)]).toEqual([401, 'UNAUTHENTICATED'])

    identity.loginAs('a')
    const wallet = await fetch(`${API}/me/wallets/constructor`, {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify({ nickname: 'Xx' }),
    })
    expect([wallet.status, await codeOf(wallet)]).toEqual([404, 'WALLET_NOT_FOUND'])
  })
})
