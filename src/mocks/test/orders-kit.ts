import { vi } from 'vitest'
import {
  CartSchema,
  OrderSchema,
  QuoteSchema,
  WalletConnectionSchema,
  type Order,
} from '@/contracts'
import { http, request } from '@/lib/http/client'

/** Preparação compartilhada dos testes de pedido: carrinho, conexão, cotação e `POST /orders`. */

export const KEY = '8d1c2b6e-4b1a-4c52-9f0e-6a7b8c9d0e1f'
export const OTHER_KEY = '1f2e3d4c-5b6a-4879-8a9b-0c1d2e3f4a5b'

export const collector = {
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  profileName: 'Ana R.',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  referralCode: 'KURIO-2026',
}

export const addItem = (editionId: string, quantity = 1) =>
  request(CartSchema, {
    method: 'POST',
    url: '/cart/items',
    data: { nftId: editionId.split('-')[0], editionId, quantity },
  })

export async function prepare(
  walletId = 'wal_a_primary',
  editionId = 'nft_001-1of10',
  quantity = 1,
) {
  await addItem(editionId, quantity)
  const wallet = { kind: 'saved', walletId }
  const connection = await request(WalletConnectionSchema, {
    method: 'POST',
    url: '/wallet-connections',
    data: { wallet },
  })
  const quote = await request(QuoteSchema, { method: 'POST', url: '/quotes', data: { wallet } })
  return { wallet, connection, quote }
}

export function orderBody(
  setup: Awaited<ReturnType<typeof prepare>>,
  extra: Record<string, unknown> = {},
) {
  return {
    quoteId: setup.quote.id,
    wallet: setup.wallet,
    connectionId: setup.connection.id,
    network: setup.quote.network ?? 'ethereum',
    collector,
    ...extra,
  }
}

export const post = (data: object, key: string | null = KEY) =>
  http.post<unknown>('/orders', data, { headers: key === null ? {} : { 'Idempotency-Key': key } })
export const place = async (data: object, key = KEY): Promise<Order> =>
  OrderSchema.parse((await post(data, key)).data)

export function atTime(offsetMs: number): void {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.now() + offsetMs)
}
