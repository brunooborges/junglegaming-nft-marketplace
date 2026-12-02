import { test as base, expect, type Page } from '@playwright/test'
import type { MockState, NftDetail, Order } from '../../src/contracts'
import type { ScenarioId } from '../../src/mocks/scenarios/ids'

/**
 * Fixture do servidor mock. O Service Worker só intercepta requisições da PÁGINA, então todo
 * controle passa por `page.evaluate(fetch(...))` (nunca `page.request`). Os ids de cenário e as
 * fixtures públicas vêm de `src/mocks` por caminho relativo: fonte única, nada é copiado.
 *
 * Por teste: abre `/`, espera `window.__mock.ready` e chama `POST /api/__mock/reset` com a opção
 * `scenarios`. Atenção: `page.clock.pauseAt` congela o `delay()` do MSW; use `fastForward`/`runFor`
 * ou um cenário sem latência.
 */

export { PUBLIC_FIXTURES } from '../../src/mocks/seed/constants'
export type { ScenarioId } from '../../src/mocks/scenarios/ids'

const API = '/api'

export interface MockResponse<T> {
  status: number
  body: T
  headers: Record<string, string>
}

async function callMock<T>(
  page: Page,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<MockResponse<T>> {
  const result = await page.evaluate(
    async ({ api, verb, target, payload, extra }) => {
      const response = await fetch(`${api}${target}`, {
        method: verb,
        headers: {
          ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...extra,
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      })
      const text = await response.text()
      return {
        status: response.status,
        body: (text === '' ? null : JSON.parse(text)) as unknown,
        headers: Object.fromEntries(response.headers.entries()),
      }
    },
    { api: API, verb: method, target: path, payload: body, extra: extraHeaders },
  )
  return result as MockResponse<T>
}

async function expectStatus<T>(response: Promise<MockResponse<T>>, expected: number): Promise<T> {
  const result = await response
  expect(result.status, JSON.stringify(result.body)).toBe(expected)
  return result.body
}

export interface MockControl {
  reset: (scenarios?: ScenarioId[]) => Promise<void>
  setScenarios: (scenarios: ScenarioId[]) => Promise<void>
  state: () => Promise<MockState>
  patchNft: (
    nftId: string,
    editions: { id: string; price?: string; available?: number; status?: string }[],
  ) => Promise<NftDetail>
  settleOrder: (
    orderId: string,
    status: 'confirmed' | 'declined',
    declineReason?: string,
  ) => Promise<Order>
  disconnectConnection: (connectionId: string) => Promise<void>
  expireSessions: (userId?: string) => Promise<void>
  /** MOCK-7: reemite o último envelope (do tipo dado) com o mesmo `eventId`. */
  duplicateLast: (type?: string) => Promise<void>
  /** MOCK-8: `nft.updated` com `version − 1` e o snapshot anterior. */
  staleNft: (nftId: string) => Promise<void>
  /** MOCK-9: o servidor mock fecha os sockets e recusa reconexão por `blockReconnectMs`. */
  disconnectSockets: (blockReconnectMs?: number) => Promise<void>
  /** `fetch` da página (passa pelo Service Worker), para asserções sobre o REST do mock. */
  fetchApi: <T = unknown>(
    path: string,
    init?: { method?: string; body?: unknown; headers?: Record<string, string> },
  ) => Promise<MockResponse<T>>
}

function createControl(page: Page): MockControl {
  return {
    reset: async (next) => {
      const payload = next === undefined ? undefined : { scenarios: next }
      await expectStatus(callMock(page, 'POST', '/__mock/reset', payload), 204)
    },
    setScenarios: async (next) => {
      await expectStatus(callMock(page, 'PUT', '/__mock/scenarios', { scenarios: next }), 204)
    },
    state: () => expectStatus(callMock<MockState>(page, 'GET', '/__mock/state'), 200),
    patchNft: (nftId, editions) =>
      expectStatus(callMock<NftDetail>(page, 'PATCH', `/__mock/nfts/${nftId}`, { editions }), 200),
    settleOrder: (orderId, status, declineReason) =>
      expectStatus(
        callMock<Order>(page, 'POST', `/__mock/orders/${orderId}/settle`, {
          status,
          declineReason,
        }),
        200,
      ),
    disconnectConnection: async (id) => {
      await expectStatus(callMock(page, 'POST', `/__mock/wallet-connections/${id}/disconnect`), 204)
    },
    expireSessions: async (userId) => {
      const payload = userId === undefined ? undefined : { userId }
      await expectStatus(callMock(page, 'POST', '/__mock/sessions/expire', payload), 204)
    },
    duplicateLast: async (type) => {
      const payload = type === undefined ? undefined : { type }
      await expectStatus(callMock(page, 'POST', '/__mock/socket/duplicate-last', payload), 204)
    },
    staleNft: async (nftId) => {
      await expectStatus(callMock(page, 'POST', '/__mock/socket/stale', { nftId }), 204)
    },
    disconnectSockets: async (blockReconnectMs) => {
      const payload = blockReconnectMs === undefined ? undefined : { blockReconnectMs }
      await expectStatus(callMock(page, 'POST', '/__mock/socket/disconnect', payload), 204)
    },
    fetchApi: (path, init) =>
      callMock(page, init?.method ?? 'GET', path, init?.body, init?.headers),
  }
}

const START_TIMEOUT_MS = 10_000
const pageErrors = new WeakMap<Page, string[]>()

/** Guarda erros de console e exceções da página para explicar uma falha de inicialização. */
function collectPageErrors(page: Page): void {
  const messages: string[] = []
  pageErrors.set(page, messages)
  page.on('console', (message) => {
    if (message.type() === 'error') messages.push(message.text())
  })
  page.on('pageerror', (error) => {
    messages.push(error.message)
  })
}

/**
 * Espera o worker, os cenários da URL e `window.__mock` (o sinal `ready`). Sem `ready` em 10 s
 * falha com o motivo (erros da página) em vez de esperar o timeout geral do teste.
 */
export async function waitForMock(page: Page): Promise<void> {
  try {
    await page.waitForFunction(
      () => (window as unknown as { __mock?: { ready: boolean } }).__mock?.ready === true,
      undefined,
      { timeout: START_TIMEOUT_MS },
    )
  } catch {
    const reasons = pageErrors.get(page) ?? []
    const detail = reasons.length > 0 ? reasons.join(' | ') : 'window.__mock never became ready'
    throw new Error(`mocks did not start: ${detail}; is the preview a build:demo?`)
  }
}

export const test = base.extend<{ scenarios: ScenarioId[]; mock: MockControl }>({
  /** Cenários ativos durante o teste (padrão: nenhum = `default`). Use `test.use({ scenarios })`. */
  scenarios: [[], { option: true }],

  mock: [
    async ({ page, scenarios }, use) => {
      collectPageErrors(page)
      await page.goto('/')
      await waitForMock(page)
      const control = createControl(page)
      await control.reset(scenarios)
      await use(control)
    },
    { auto: true },
  ],
})

export { expect }
