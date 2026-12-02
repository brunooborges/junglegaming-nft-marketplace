import {
  WalletListSchema,
  type CreateWalletRequest,
  type UpdateWalletRequest,
  type WalletList,
} from '@/contracts'
import { request } from '@/lib/http/client'

/** WAL-1..WAL-3 (docs/contracts.md §4.9). Não há exclusão nem troca de papéis (fora do escopo). */

export function fetchWallets(signal?: AbortSignal): Promise<WalletList> {
  return request(WalletListSchema, { url: '/me/wallets', signal })
}

export function createWallet(body: CreateWalletRequest): Promise<WalletList> {
  return request(WalletListSchema, { method: 'POST', url: '/me/wallets', data: body })
}

export function updateWallet(walletId: string, body: UpdateWalletRequest): Promise<WalletList> {
  return request(WalletListSchema, {
    method: 'PATCH',
    url: `/me/wallets/${encodeURIComponent(walletId)}`,
    data: body,
  })
}
