import type {
  CollectionSlug,
  DeclineReason,
  EditionLabel,
  ImageRef,
  Network,
  Order,
  Quote,
  UnavailableReason,
  WalletConnection,
  WalletFields,
  WalletRole,
} from '@/contracts'

export const SCHEMA_VERSION = 1

export type SeqKey = 'ord' | 'ci' | 'qt' | 'wc' | 'cart' | 'usr' | 'wal'

export interface EditionRecord {
  id: string
  nftId: string
  label: EditionLabel

  price: string | null
  supply: number

  available: number
  maxPerOrder: number
  unavailableReason: UnavailableReason | null
}

export interface NftRecord {
  id: string
  name: string
  creator: { name: string; handle: string }
  collectionSlug: CollectionSlug
  chain: Network

  images: ImageRef[]
  description: string
  tokenId: string
  contractAddress: string
  attributes: { trait: string; value: string }[]
  rating: { average: number; count: number }
  listedAt: string
  trendingScore: number
  version: number

  editions: EditionRecord[]
}

export interface PasswordRecord {
  hash: string
  salt: string
  iterations: number
}

export interface UserRecord {
  id: string
  email: string
  username: string
  displayName: string
  ensName: string
  walletNickname: string
  avatarUrl: string | null
  password: PasswordRecord
  updatedAt: string
}

export interface SessionRecord {
  token: string
  userId: string
  issuedAt: string
  expiresAt: string
}

export interface FavoriteRecord {
  nftId: string
  addedAt: string
}

export interface CartItemRecord {
  id: string
  nftId: string
  editionId: string
  quantity: number
  priceAtAdd: string
  lockedByOrderId: string | null
  addedAt: string
}

export interface CartRecord {
  id: string

  ownerKey: string
  items: CartItemRecord[]
  couponCode: string | null
  version: number
  updatedAt: string
}

export interface CouponRecord {
  code: string
  kind: 'percent' | 'fixed'
  value: string
  minSubtotal: string | null
  expiresAt: string
}

export interface WalletRecord extends WalletFields {
  id: string
  userId: string
  role: WalletRole
  sameAsPrimary: boolean
  createdAt: string
  updatedAt: string
}

export interface ConnectionRecord extends WalletConnection {
  userId: string

  dropAtMs: number | null
}

export interface QuoteRecord {
  quote: Quote

  userId: string | null
  createdAtMs: number
  expiresAtMs: number
}

export type SettleOutcome = { status: 'confirmed' } | { status: 'declined'; reason: DeclineReason }

export interface OrderRecord {
  order: Order

  settleAtMs: number | null
  outcome: SettleOutcome
  connectionId: string

  txHash: string
}

export interface IdempotencyRecord {
  bodyHash: string
  orderId: string
  expiresAtMs: number
}

export interface MockDbState {
  schemaVersion: typeof SCHEMA_VERSION
  seedVersion: number
  seq: Record<SeqKey, number>
  nfts: Record<string, NftRecord>
  users: Record<string, UserRecord>
  sessions: Record<string, SessionRecord>

  favorites: Record<string, FavoriteRecord[]>

  carts: Record<string, CartRecord>
  coupons: Record<string, CouponRecord>
  referralCodes: string[]
  wallets: Record<string, WalletRecord>
  connections: Record<string, ConnectionRecord>
  quotes: Record<string, QuoteRecord>
  orders: Record<string, OrderRecord>

  idempotency: Record<string, IdempotencyRecord>
}
