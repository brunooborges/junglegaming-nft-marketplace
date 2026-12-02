import { PUBLIC_FIXTURES, expect, test, waitForMock } from './fixtures/mock'

/**
 * Servidor mock (Passo 5): cenário por URL, reset, fixture por teste, offline. Roda no build de
 * demonstração (`pnpm build:demo`), apenas no projeto desktop (`testIgnore` nos demais em playwright.config.ts): o servidor mock não depende de viewport.
 */

const DB_KEY = 'kurio-mock:db:v1'

interface Listing {
  total: number
}
interface Detail {
  editions: { price: string }[]
}

test.describe('?scenario= na URL', () => {
  test('catalog-empty esvazia GET /nfts, sai da URL e persiste após recarregar', async ({
    page,
    mock,
  }) => {
    await page.goto('/?scenario=catalog-empty&q=aurora')
    await waitForMock(page)

    const url = new URL(page.url())
    expect(url.searchParams.has('scenario')).toBe(false)
    expect(url.searchParams.get('q')).toBe('aurora')
    expect((await mock.fetchApi<Listing>('/nfts')).body.total).toBe(0)
    expect((await mock.state()).scenarios).toEqual(['catalog-empty'])

    await page.reload()
    await waitForMock(page)
    expect((await mock.fetchApi<Listing>('/nfts')).body.total).toBe(0)
  })

  test('um id desconhecido é ignorado sem quebrar a página', async ({ page, mock }) => {
    await page.goto('/?scenario=nao-existe')
    await waitForMock(page)

    expect((await mock.state()).scenarios).toEqual([])
    expect((await mock.fetchApi<Listing>('/nfts')).body.total).toBe(64)
  })
})

test.describe('reset', () => {
  test('restaura a seed byte a byte no localStorage', async ({ page, mock }) => {
    const seeded = await page.evaluate((key) => localStorage.getItem(key), DB_KEY)
    expect(seeded).not.toBeNull()

    await mock.patchNft('nft_001', [{ id: 'nft_001-1of1', price: '9.99' }])
    expect(await page.evaluate((key) => localStorage.getItem(key), DB_KEY)).not.toBe(seeded)
    const changed = await mock.fetchApi<Detail>('/nfts/nft_001')
    expect(changed.body.editions[0]?.price).toBe('9.99')

    await mock.reset()

    expect(await page.evaluate((key) => localStorage.getItem(key), DB_KEY)).toBe(seeded)
    const restored = await mock.fetchApi<Detail>('/nfts/nft_001')
    expect(restored.body.editions[0]?.price).toBe('4.20')
  })

  test('o fixture reinicia o estado a cada teste (nada vaza do anterior)', async ({ mock }) => {
    const detail = await mock.fetchApi<Detail>('/nfts/nft_001')

    expect(detail.body.editions[0]?.price).toBe('4.20')
    expect((await mock.state()).scenarios).toEqual([])
  })
})

test.describe('opção scenarios do fixture', () => {
  test.use({ scenarios: ['http-503'] })

  test('aplica http-503 em GET /nfts com retryAfterMs e Retry-After', async ({ mock }) => {
    const response = await mock.fetchApi<{ error: { code: string; retryAfterMs: number } }>('/nfts')

    expect(response.status).toBe(503)
    expect(response.body.error).toMatchObject({ code: 'SERVICE_UNAVAILABLE', retryAfterMs: 1000 })
    expect(response.headers['retry-after']).toBe('1')
    expect((await mock.fetchApi('/catalog/facets')).status).toBe(200)
  })
})

test.describe('cenários reprodutíveis', () => {
  test('flaky-then-ok repete a mesma sequência depois de cada reset', async ({ page, mock }) => {
    // O reset derruba os sockets; na reconexão o catálogo ativo refaz GET /nfts e consumiria
    // uma das falhas contadas. A página de detalhe não mantém listas do catálogo ativas.
    await page.goto('/nft/nft_001')
    await waitForMock(page)
    const run = async (): Promise<number[]> => {
      await mock.reset(['flaky-then-ok'])
      const statuses: number[] = []
      for (let i = 0; i < 5; i += 1) statuses.push((await mock.fetchApi('/nfts')).status)
      return statuses
    }

    expect(await run()).toEqual([503, 503, 503, 200, 200])
    expect(await run()).toEqual([503, 503, 503, 200, 200])
  })

  test('o login semeado funciona com as credenciais públicas da seed', async ({ mock }) => {
    const login = await mock.fetchApi<{ session: { token: string } }>('/auth/login', {
      method: 'POST',
      body: {
        email: PUBLIC_FIXTURES.users.a.email,
        password: PUBLIC_FIXTURES.users.a.password,
      },
    })

    expect(login.status).toBe(200)
    expect(login.body.session.token).toBeTruthy()
  })
})

test.describe('offline', () => {
  test('falha como erro de rede, mas /__mock continua acessível', async ({ page, mock }) => {
    await mock.setScenarios(['offline'])

    const outcome = await page.evaluate(async () => {
      try {
        await fetch('/api/nfts')
        return 'ok'
      } catch {
        return 'network-error'
      }
    })

    expect(outcome).toBe('network-error')
    expect((await mock.state()).scenarios).toEqual(['offline'])
    await mock.setScenarios([])
    expect((await mock.fetchApi('/nfts')).status).toBe(200)
  })
})
