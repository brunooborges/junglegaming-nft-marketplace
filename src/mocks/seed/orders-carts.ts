import type { Order } from '@/contracts'
import { blockNumberFor, explorerPathFor } from '@/mocks/domain/receipt'
import type { CartRecord, NftRecord, OrderRecord } from '@/mocks/db/types'
import { ORD_A_TX_HASH, SEED_EPOCH_MS } from './constants'
import { daysAgoIso } from './nft-factory'
import { buildWallets } from './users'

/** Pedido confirmado de A (`ord_a_0001`) e o carrinho de B. */

const SETTLE_MS = 3000

export function buildSeedOrders(nfts: Record<string, NftRecord>): OrderRecord[] {
  const nft = nfts.nft_001
  const wallet = buildWallets()[0]
  if (!nft || !wallet) throw new Error('seed incompleta: nft_001 ou carteira de A')
  const createdMs = SEED_EPOCH_MS - 3 * 86_400_000
  const createdAt = new Date(createdMs).toISOString()
  const settledAt = new Date(createdMs + SETTLE_MS).toISOString()
  const image = nft.images[0]
  if (!image) throw new Error('seed incompleta: imagem de nft_001')

  const order: Order = {
    id: 'ord_a_0001',
    userId: 'usr_a',
    status: 'confirmed',
    version: 2,
    quoteId: 'qt_a_0001',
    network: 'ethereum',
    wallet: {
      id: wallet.id,
      role: wallet.role,
      nickname: wallet.nickname,
      address: wallet.address,
      walletType: wallet.walletType,
    },
    collector: {
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      profileName: 'Ana R.',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
      referralCode: 'KURIO-2026',
    },
    items: [
      {
        cartItemId: 'ci_a_0001',
        nftId: nft.id,
        editionId: 'nft_001-1of50',
        name: nft.name,
        editionLabel: '1/50',
        image,
        chain: 'ethereum',
        quantity: 2,
        unitPrice: '0.45',
        lineTotal: '0.9',
      },
    ],
    subtotal: '0.9',
    discount: '0.09',
    networkFee: '0.0042',
    total: '0.8142',
    coupon: { code: 'KURIO10', discount: '0.09' },
    createdAt,
    updatedAt: settledAt,
    settledAt,
    declineReason: null,
    receipt: {
      txHash: ORD_A_TX_HASH,
      explorerPath: explorerPathFor(ORD_A_TX_HASH),
      blockNumber: blockNumberFor(ORD_A_TX_HASH),
      confirmedAt: settledAt,
    },
  }
  return [
    {
      order,
      settleAtMs: null,
      outcome: { status: 'confirmed' },
      connectionId: 'wc_a_0001',
      txHash: ORD_A_TX_HASH,
    },
  ]
}

export function buildSeedCarts(): CartRecord[] {
  const addedAt = daysAgoIso(1)
  return [
    {
      id: 'cart_b',
      ownerKey: 'user:usr_b',
      items: [
        {
          id: 'ci_b_0001',
          nftId: 'nft_006',
          editionId: 'nft_006-1of10',
          quantity: 1,
          priceAtAdd: '0.90',
          lockedByOrderId: null,
          addedAt,
        },
      ],
      couponCode: null,
      version: 1,
      updatedAt: addedAt,
    },
  ]
}
