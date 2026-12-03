import {
  OrderSchema,
  ProfileSchema,
  WalletConnectionSchema,
  WalletListSchema,
  type CreateOrderRequest,
  type Order,
  type Profile,
  type WalletConnection,
  type WalletList,
  type WalletSelection,
} from '@/contracts'
import { request } from '@/lib/http/client'

export function fetchWallets(signal?: AbortSignal): Promise<WalletList> {
  return request(WalletListSchema, { url: '/me/wallets', signal })
}

export function fetchProfile(signal?: AbortSignal): Promise<Profile> {
  return request(ProfileSchema, { url: '/me/profile', signal })
}

export function createWalletConnection(wallet: WalletSelection): Promise<WalletConnection> {
  return request(WalletConnectionSchema, {
    method: 'POST',
    url: '/wallet-connections',
    data: { wallet },
  })
}

export function fetchWalletConnection(
  connectionId: string,
  signal?: AbortSignal,
): Promise<WalletConnection> {
  return request(WalletConnectionSchema, {
    url: `/wallet-connections/${encodeURIComponent(connectionId)}`,
    signal,
  })
}

export function createOrder(body: CreateOrderRequest, idempotencyKey: string): Promise<Order> {
  return request(OrderSchema, {
    method: 'POST',
    url: '/orders',
    data: body,
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}
