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

/** Estado persistido do servidor mock. Só JSON: sobrevive a `structuredClone` e `localStorage`. */

export const SCHEMA_VERSION = 1

export type SeqKey = 'ord' | 'ci' | 'qt' | 'wc' | 'cart' | 'usr' | 'wal'

export interface EditionRecord {
  id: string
  nftId: string
  label: EditionLabel
  /** `null` quando a edição está indisponível. */
  price: string | null
  supply: number
  /** Líquido de reservas (O3): reserva −q, recusa +q, confirmação 0. */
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
  /** `images[0]` é a imagem principal. */
  images: ImageRef[]
  description: string
  tokenId: string
  contractAddress: string
  attributes: { trait: string; value: string }[]
  rating: { average: number; count: number }
  listedAt: string
  trendingScore: number
  version: number
  /** Sempre 4, na ordem 1/1, 1/10, 1/50, ABERTA. */
  editions: EditionRecord[]
}

export interface PasswordRecord {
  /** PBKDF2-SHA-256 em hexadecimal. */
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
  /** `user:<id>` ou `guest:<id>`. */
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
  /** Instante (ms) em que o cenário `wallet-disconnect` derruba a conexão. */
  dropAtMs: number | null
}

export interface QuoteRecord {
  quote: Quote
  /** `null` para visitante. */
  userId: string | null
  createdAtMs: number
  expiresAtMs: number
}

export type SettleOutcome = { status: 'confirmed' } | { status: 'declined'; reason: DeclineReason }

export interface OrderRecord {
  order: Order
  /** `null`: fica pendente até MOCK-5 (`payment-pending-long`) ou já é terminal. */
  settleAtMs: number | null
  outcome: SettleOutcome
  connectionId: string
  /** `0x` + SHA-256 do id do pedido, calculado na criação (a liquidação é síncrona). */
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
  /** Por userId, mais recente primeiro. */
  favorites: Record<string, FavoriteRecord[]>
  /** Por `ownerKey`. */
  carts: Record<string, CartRecord>
  coupons: Record<string, CouponRecord>
  referralCodes: string[]
  wallets: Record<string, WalletRecord>
  connections: Record<string, ConnectionRecord>
  quotes: Record<string, QuoteRecord>
  orders: Record<string, OrderRecord>
  /** Chave `<userId>:<Idempotency-Key>`. */
  idempotency: Record<string, IdempotencyRecord>
}
