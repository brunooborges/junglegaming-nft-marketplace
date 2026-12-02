import type { CreateOrderRequest, Order, Quote, WalletConnection } from '@/contracts'

/** Fixtures só de teste (valores de contrato válidos); os dados de negócio reais vêm do servidor mock. */

export function buildQuote(overrides: Partial<Quote> = {}): Quote {
  return {
    id: 'qt_1',
    ownerKey: 'user:usr_a',
    cartVersion: 2,
    network: 'ethereum',
    walletId: 'wal_a_primary',
    walletKey: 'wal_a_primary',
    lines: [
      {
        itemId: 'ci_1',
        nftId: 'nft_001',
        editionId: 'nft_001-open',
        nftVersion: 1,
        name: 'Emerald Ape #042',
        editionLabel: 'ABERTA',
        image: { src: '/a.webp', alt: 'a', width: 1, height: 1 },
        chain: 'ethereum',
        quantity: 2,
        unitPrice: '0.08',
        lineTotal: '0.16',
        available: 100,
        issues: [],
      },
    ],
    subtotal: '0.16',
    discount: '0',
    networkFee: '0.0042',
    total: '0.1642',
    coupon: null,
    issues: [],
    isPurchasable: true,
    createdAt: '2026-06-01T12:00:00.000Z',
    expiresAt: '2026-06-01T12:05:00.000Z',
    hash: 'h1',
    ...overrides,
  }
}

export function buildRequest(overrides: Partial<CreateOrderRequest> = {}): CreateOrderRequest {
  return {
    quoteId: 'qt_1',
    wallet: { kind: 'saved', walletId: 'wal_a_primary' },
    connectionId: 'wc_1',
    network: 'ethereum',
    collector: {
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      profileName: 'Ana R.',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
      referralCode: 'KURIO-2026',
    },
    ...overrides,
  }
}

export function buildConnection(overrides: Partial<WalletConnection> = {}): WalletConnection {
  return {
    id: 'wc_2',
    walletId: 'wal_a_primary',
    walletKey: 'wal_a_primary',
    address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
    network: 'ethereum',
    status: 'connected',
    disconnectReason: null,
    connectedAt: '2026-06-01T12:00:00.000Z',
    disconnectedAt: null,
    version: 1,
    ...overrides,
  }
}

export function buildOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord_1',
    userId: 'usr_a',
    status: 'pending',
    version: 1,
    quoteId: 'qt_1',
    network: 'ethereum',
    wallet: {
      id: 'wal_a_primary',
      role: 'primary',
      nickname: 'Carteira principal',
      address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
      walletType: 'metamask',
    },
    collector: buildRequest().collector,
    items: [],
    subtotal: '0.16',
    discount: '0',
    networkFee: '0.0042',
    total: '0.1642',
    coupon: null,
    createdAt: '2026-06-01T12:00:00.000Z',
    updatedAt: '2026-06-01T12:00:00.000Z',
    settledAt: null,
    declineReason: null,
    receipt: null,
    ...overrides,
  }
}
