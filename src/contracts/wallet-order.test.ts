import { describe, expect, it } from 'vitest'
import {
  CollectorSchema,
  CreateOrderRequestSchema,
  CreateWalletRequestSchema,
  OrderListQuerySchema,
  OrderListSchema,
  OrderSchema,
  UpdateWalletRequestSchema,
  WalletConnectionSchema,
  WalletListSchema,
  WalletSchema,
  WalletSelectionSchema,
  isValidWalletAddress,
} from './index'

const image = { src: '/images/nfts/nft_001.webp', alt: 'Macaco', width: 640, height: 640 }
const ethAddress = '0x00000000000000000000000000000000000000aa'
const solAddress = '7Vbmv1jt4vyuqBZcpYPpnVhrqVe5e6ZPb6JxDcffRHUM'

const walletFields = {
  displayName: 'Ana Ribeiro',
  nickname: 'Principal',
  network: 'ethereum',
  profileName: 'Ana R',
  address: ethAddress,
  secondaryEnsOrAddress: null,
  walletType: 'metamask',
  referralCode: 'KURIO-2026',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
}

const wallet = {
  ...walletFields,
  id: 'wal_1',
  role: 'primary',
  sameAsPrimary: false,
  createdAt: '2026-06-01T12:00:00.000Z',
  updatedAt: '2026-06-01T12:00:00.000Z',
}

const connection = {
  id: 'wc_1',
  walletId: 'wal_1',
  walletKey: 'wal_1',
  address: ethAddress,
  network: 'ethereum',
  status: 'connected',
  disconnectReason: null,
  connectedAt: '2026-06-01T12:00:00.000Z',
  disconnectedAt: null,
  version: 1,
}

const collector = {
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  profileName: 'Ana R',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  referralCode: 'KURIO-2026',
}

const order = {
  id: 'ord_1',
  userId: 'usr_a',
  status: 'pending',
  version: 1,
  quoteId: 'qt_1',
  network: 'ethereum',
  wallet: {
    id: 'wal_1',
    role: 'primary',
    nickname: 'Principal',
    address: ethAddress,
    walletType: 'metamask',
  },
  collector,
  items: [
    {
      cartItemId: 'ci_1',
      nftId: 'nft_007',
      editionId: 'nft_007-1of50',
      name: 'Sete',
      editionLabel: '1/50',
      image,
      chain: 'ethereum',
      quantity: 2,
      unitPrice: '0.1',
      lineTotal: '0.2',
    },
  ],
  subtotal: '0.2',
  discount: '0',
  networkFee: '0.0042',
  total: '0.2042',
  coupon: null,
  createdAt: '2026-06-01T12:00:00.000Z',
  updatedAt: '2026-06-01T12:00:00.000Z',
  settledAt: null,
  declineReason: null,
  receipt: null,
}
const receipt = {
  txHash: `0x${'ab'.repeat(32)}`,
  explorerPath: `/explorer/tx/0x${'ab'.repeat(32)}`,
  blockNumber: 19_000_000,
  confirmedAt: '2026-06-01T12:00:03.000Z',
}
const confirmed = {
  ...order,
  status: 'confirmed',
  version: 2,
  settledAt: receipt.confirmedAt,
  receipt,
}

describe('isValidWalletAddress', () => {
  it('validates ethereum/polygon as 0x + 40 hex and solana as base58 32-44', () => {
    expect(isValidWalletAddress('ethereum', ethAddress)).toBe(true)
    expect(isValidWalletAddress('polygon', ethAddress)).toBe(true)
    expect(isValidWalletAddress('solana', solAddress)).toBe(true)
    expect(isValidWalletAddress('ethereum', solAddress)).toBe(false)
    expect(isValidWalletAddress('solana', ethAddress)).toBe(false)
    expect(isValidWalletAddress('ethereum', '0x123')).toBe(false)
  })
})

describe('WalletSchema / WalletListSchema / WalletConnectionSchema', () => {
  it('accepts a wallet and a list of 0..2 wallets', () => {
    expect(WalletSchema.safeParse(wallet).success).toBe(true)
    expect(WalletListSchema.safeParse({ items: [] }).success).toBe(true)
    expect(
      WalletListSchema.safeParse({ items: [wallet, { ...wallet, id: 'wal_2', role: 'secondary' }] })
        .success,
    ).toBe(true)
    expect(WalletListSchema.safeParse({ items: [wallet, wallet, wallet] }).success).toBe(false)
  })

  it.each([
    ['unknown wallet type', { walletType: 'ledger' }],
    ['unknown role', { role: 'tertiary' }],
    ['unknown network', { network: 'bitcoin' }],
    ['missing sameAsPrimary', { sameAsPrimary: undefined }],
  ])('rejects a wallet with %s', (_label, patch) => {
    expect(WalletSchema.safeParse({ ...wallet, ...patch }).success).toBe(false)
  })

  it('validates connections, including a disconnected one with a reason', () => {
    expect(WalletConnectionSchema.safeParse(connection).success).toBe(true)
    expect(
      WalletConnectionSchema.safeParse({
        ...connection,
        status: 'disconnected',
        disconnectReason: 'provider',
        disconnectedAt: '2026-06-01T12:00:02.000Z',
        version: 2,
      }).success,
    ).toBe(true)
    expect(WalletConnectionSchema.safeParse({ ...connection, status: 'half-open' }).success).toBe(
      false,
    )
    expect(WalletConnectionSchema.safeParse({ ...connection, walletId: null }).success).toBe(true)
  })
})

describe('wallet requests', () => {
  it('accepts a full primary wallet', () => {
    expect(CreateWalletRequestSchema.safeParse({ role: 'primary', ...walletFields }).success).toBe(
      true,
    )
  })

  it('accepts a secondary "same as primary" with no other fields', () => {
    expect(
      CreateWalletRequestSchema.safeParse({ role: 'secondary', sameAsPrimary: true }).success,
    ).toBe(true)
    expect(
      CreateWalletRequestSchema.safeParse({ role: 'primary', sameAsPrimary: true }).success,
    ).toBe(false)
  })

  it('validates the address against the selected network', () => {
    const bad = { role: 'primary', ...walletFields, network: 'solana' }

    expect(CreateWalletRequestSchema.safeParse(bad).success).toBe(false)
    expect(CreateWalletRequestSchema.safeParse({ ...bad, address: solAddress }).success).toBe(true)
  })

  it.each([
    ['bad ENS', { ensName: 'ana.com' }],
    ['bad referral code', { referralCode: 'x' }],
    ['short nickname', { nickname: 'x' }],
    ['missing ENS (D3: required)', { ensName: undefined }],
    ['bad secondary ENS/address', { secondaryEnsOrAddress: 'not valid' }],
  ])('rejects %s', (_label, patch) => {
    expect(
      CreateWalletRequestSchema.safeParse({ role: 'primary', ...walletFields, ...patch }).success,
    ).toBe(false)
  })

  it('accepts a valid secondary ENS or address', () => {
    for (const secondaryEnsOrAddress of ['bia.eth', ethAddress]) {
      expect(
        CreateWalletRequestSchema.safeParse({
          role: 'primary',
          ...walletFields,
          secondaryEnsOrAddress,
        }).success,
      ).toBe(true)
    }
  })

  it('accepts a wallet without secondaryEnsOrAddress (omitted or null)', () => {
    const withoutSecondary: Record<string, unknown> = { ...walletFields }
    delete withoutSecondary.secondaryEnsOrAddress

    expect(
      CreateWalletRequestSchema.safeParse({ role: 'primary', ...withoutSecondary }).success,
    ).toBe(true)
    expect(
      WalletSelectionSchema.safeParse({ kind: 'oneOff', wallet: withoutSecondary }).success,
    ).toBe(true)
    expect(
      WalletSelectionSchema.safeParse({
        kind: 'oneOff',
        wallet: { ...walletFields, secondaryEnsOrAddress: null },
      }).success,
    ).toBe(true)
  })

  it('update: sameAsPrimary true alone, or false with every WalletField', () => {
    expect(UpdateWalletRequestSchema.safeParse({ sameAsPrimary: true }).success).toBe(true)
    expect(
      UpdateWalletRequestSchema.safeParse({ sameAsPrimary: false, ...walletFields }).success,
    ).toBe(true)
    // false without the fields, or with only some of them, is invalid
    expect(UpdateWalletRequestSchema.safeParse({ sameAsPrimary: false }).success).toBe(false)
    expect(
      UpdateWalletRequestSchema.safeParse({ sameAsPrimary: false, nickname: 'Nova' }).success,
    ).toBe(false)
    // true cannot be combined with fields
    expect(
      UpdateWalletRequestSchema.safeParse({ sameAsPrimary: true, nickname: 'Nova' }).success,
    ).toBe(false)
    // full-field branch still validates addresses
    expect(
      UpdateWalletRequestSchema.safeParse({
        sameAsPrimary: false,
        ...walletFields,
        address: 'bad',
      }).success,
    ).toBe(false)
  })

  it('accepts partial wallet updates, but never a role change', () => {
    expect(UpdateWalletRequestSchema.safeParse({ nickname: 'Nova' }).success).toBe(true)
    expect(UpdateWalletRequestSchema.safeParse({ nickname: undefined }).success).toBe(false)
    expect(
      UpdateWalletRequestSchema.safeParse({ network: 'solana', address: solAddress }).success,
    ).toBe(true)
    expect(
      UpdateWalletRequestSchema.safeParse({ address: 'not-checked-without-network' }).success,
    ).toBe(true)
    expect(UpdateWalletRequestSchema.safeParse({ nickname: 'x' }).success).toBe(false)
    expect(UpdateWalletRequestSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateWalletRequestSchema.safeParse({ nickname: 'Nova', role: 'secondary' }).success,
    ).toBe(false)
  })

  it('validates wallet selections (saved or one-off)', () => {
    expect(WalletSelectionSchema.safeParse({ kind: 'saved', walletId: 'wal_1' }).success).toBe(true)
    expect(WalletSelectionSchema.safeParse({ kind: 'oneOff', wallet: walletFields }).success).toBe(
      true,
    )
    expect(
      WalletSelectionSchema.safeParse({
        kind: 'oneOff',
        wallet: { ...walletFields, address: 'bad' },
      }).success,
    ).toBe(false)
    expect(WalletSelectionSchema.safeParse({ kind: 'other' }).success).toBe(false)
  })
})

describe('OrderSchema', () => {
  it('accepts a pending order, a confirmed order with receipt and a declined one', () => {
    expect(OrderSchema.safeParse(order).success).toBe(true)
    expect(OrderSchema.safeParse(confirmed).success).toBe(true)
    expect(
      OrderSchema.safeParse({
        ...order,
        status: 'declined',
        version: 2,
        declineReason: 'insufficient_funds',
        settledAt: receipt.confirmedAt,
      }).success,
    ).toBe(true)
  })

  it('requires the receipt if and only if the order is confirmed', () => {
    expect(OrderSchema.safeParse({ ...confirmed, receipt: null }).success).toBe(false)
    expect(OrderSchema.safeParse({ ...order, receipt }).success).toBe(false)
  })

  it.each([
    ['unknown status', { status: 'shipped' }],
    ['numeric total', { total: 0.2042 }],
    ['bad decline reason', { declineReason: 'bored' }],
    ['version 0', { version: 0 }],
    ['bad item quantity', { items: [{ ...order.items[0], quantity: 0 }] }],
  ])('rejects %s', (_label, patch) => {
    expect(OrderSchema.safeParse({ ...order, ...patch }).success).toBe(false)
  })

  it('rejects a malformed tx hash in the receipt', () => {
    expect(
      OrderSchema.safeParse({ ...confirmed, receipt: { ...receipt, txHash: '0x12' } }).success,
    ).toBe(false)
  })

  it('validates the order list wrapper', () => {
    expect(OrderListSchema.safeParse({ items: [order, confirmed] }).success).toBe(true)
    expect(OrderListSchema.safeParse({ items: [{ id: 'x' }] }).success).toBe(false)
  })
})

describe('order requests', () => {
  const request = {
    quoteId: 'qt_1',
    wallet: { kind: 'saved', walletId: 'wal_1' },
    connectionId: 'wc_1',
    network: 'ethereum',
    collector,
  }

  it('accepts a CreateOrderRequest with an optional note', () => {
    expect(CreateOrderRequestSchema.safeParse(request).success).toBe(true)
    expect(CollectorSchema.safeParse({ ...collector, note: 'Presente' }).success).toBe(true)
  })

  it.each([
    ['bad collector email', { collector: { ...collector, email: 'x' } }],
    ['missing referral', { collector: { ...collector, referralCode: undefined } }],
    ['note too long', { collector: { ...collector, note: 'x'.repeat(501) } }],
    ['missing connection', { connectionId: undefined }],
    ['bad network', { network: 'dogechain' }],
  ])('rejects %s', (_label, patch) => {
    expect(CreateOrderRequestSchema.safeParse({ ...request, ...patch }).success).toBe(false)
  })

  it('validates the list query: status, txHash and limit 1..50 (default 20)', () => {
    expect(OrderListQuerySchema.parse({})).toEqual({ limit: 20 })
    expect(OrderListQuerySchema.parse({ status: 'pending', limit: '50' })).toEqual({
      status: 'pending',
      limit: 50,
    })
    expect(OrderListQuerySchema.safeParse({ txHash: receipt.txHash }).success).toBe(true)
    expect(OrderListQuerySchema.safeParse({ txHash: '0xabc' }).success).toBe(false)
    expect(OrderListQuerySchema.safeParse({ limit: '51' }).success).toBe(false)
    expect(OrderListQuerySchema.safeParse({ status: 'lost' }).success).toBe(false)
  })
})
