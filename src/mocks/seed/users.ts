import type { FavoriteRecord, UserRecord, WalletRecord } from '@/mocks/db/types'
import { SEED_EPOCH_MS, SEED_PASSWORDS } from './constants'
import { daysAgoIso } from './nft-factory'

/** Usuários A e B (docs/contracts.md §8). A senha em claro só existe em `PUBLIC_FIXTURES`. */

export function buildUsers(): UserRecord[] {
  return [
    {
      id: 'usr_a',
      email: 'ana@kurio.test',
      username: 'anaribeiro',
      displayName: 'Ana Ribeiro',
      ensName: 'ana.eth',
      walletNickname: 'Carteira principal',
      avatarUrl: null,
      password: { ...SEED_PASSWORDS.a },
      updatedAt: daysAgoIso(10),
    },
    {
      id: 'usr_b',
      email: 'beatriz@kurio.test',
      username: 'beatrizlima',
      displayName: 'Beatriz Lima',
      ensName: 'beatriz.eth',
      walletNickname: 'Carteira Bia',
      avatarUrl: null,
      password: { ...SEED_PASSWORDS.b },
      updatedAt: daysAgoIso(10),
    },
  ]
}

const SOLANA_ADDRESS_B = 'YBwT3RqXDue2vCE4czVvPUzeE8JJuSXGYBwT3RqXDue2'

export function buildWallets(): WalletRecord[] {
  const created = daysAgoIso(9)
  return [
    {
      id: 'wal_a_primary',
      userId: 'usr_a',
      role: 'primary',
      sameAsPrimary: false,
      displayName: 'Ana Ribeiro',
      nickname: 'Carteira principal',
      network: 'ethereum',
      profileName: 'Ana R.',
      address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
      secondaryEnsOrAddress: null,
      walletType: 'metamask',
      referralCode: 'KURIO-2026',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
      createdAt: created,
      updatedAt: created,
    },
    {
      id: 'wal_a_secondary',
      userId: 'usr_a',
      role: 'secondary',
      sameAsPrimary: false,
      displayName: 'Ana Ribeiro',
      nickname: 'Carteira Polygon',
      network: 'polygon',
      profileName: 'Ana R.',
      address: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
      secondaryEnsOrAddress: null,
      walletType: 'walletconnect',
      referralCode: 'GREENMINT',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
      createdAt: created,
      updatedAt: created,
    },
    {
      id: 'wal_b_primary',
      userId: 'usr_b',
      role: 'primary',
      sameAsPrimary: false,
      displayName: 'Beatriz Lima',
      nickname: 'Carteira Bia',
      network: 'solana',
      profileName: 'Bia Lima',
      address: SOLANA_ADDRESS_B,
      secondaryEnsOrAddress: null,
      walletType: 'coinbase',
      referralCode: 'AMIGO-MINT',
      email: 'beatriz@kurio.test',
      ensName: 'beatriz.eth',
      createdAt: created,
      updatedAt: created,
    },
  ]
}

/** Mais recente primeiro (docs/contracts.md §3). */
export function buildFavorites(): Record<string, FavoriteRecord[]> {
  const at = (days: number): string => new Date(SEED_EPOCH_MS - days * 86_400_000).toISOString()
  return {
    usr_a: [
      { nftId: 'nft_001', addedAt: at(1) },
      { nftId: 'nft_003', addedAt: at(3) },
      { nftId: 'nft_010', addedAt: at(5) },
    ],
    usr_b: [{ nftId: 'nft_004', addedAt: at(2) }],
  }
}
