/**
 * Constantes da seed e fixtures públicas. Folha do grafo de imports: sem alias `@/` e sem
 * dependências, para o `e2e/` importar `PUBLIC_FIXTURES` por caminho relativo (fonte única).
 */

/** Incrementar sempre que a seed mudar: bancos persistidos de outra versão são recriados. */
export const SEED_VERSION = 2

/** Âncora de tempo da seed (docs/contracts.md §8); nada na seed usa `Date.now()`. */
export const SEED_EPOCH = '2026-06-01T12:00:00.000Z'
export const SEED_EPOCH_MS = Date.parse(SEED_EPOCH)

const DAY_MS = 24 * 60 * 60 * 1000
/** `tab=new`: `listedAt ≥ SEED_EPOCH − 14 dias`. */
export const NEW_WINDOW_MS = 14 * DAY_MS
/** `tab=trending`: `trendingScore ≥ 70`. */
export const TRENDING_THRESHOLD = 70
/** Janela de listagem da seed: `SEED_EPOCH − 120 dias .. SEED_EPOCH`. */
export const LISTING_WINDOW_MS = 120 * DAY_MS

export const SEED_PRNG_SEED = 42
export const NFT_COUNT = 64
export const PRICE_FLOOR = '0.02'
export const PRICE_CEILING = '12.30'

export const FEATURED_NFT_ID = 'nft_001'
export const HIGHLIGHTS_SIZE = 8

export interface CouponSeed {
  code: string
  kind: 'percent' | 'fixed'
  value: string
  minSubtotal: string | null
  expiresAt: string
}

export const COUPON_SEEDS: readonly CouponSeed[] = [
  {
    code: 'KURIO10',
    kind: 'percent',
    value: '10',
    minSubtotal: null,
    expiresAt: '2099-12-31T23:59:59.000Z',
  },
  {
    code: 'MINT15',
    kind: 'percent',
    value: '15',
    minSubtotal: '1.0',
    expiresAt: '2099-12-31T23:59:59.000Z',
  },
  {
    code: 'EXPIRED20',
    kind: 'percent',
    value: '20',
    minSubtotal: null,
    expiresAt: '2025-01-01T00:00:00.000Z',
  },
]

export const REFERRAL_CODE_SEEDS: readonly string[] = ['KURIO-2026', 'GREENMINT', 'AMIGO-MINT']

/** Hash PBKDF2 pré-computado (100 000 iterações); `users.test.ts` o recalcula. */
export const SEED_PASSWORDS = {
  a: {
    hash: 'e7e9c3af78bd37e89fb4df711be6003c0fa0803c24bfa4d55e497e09f8072674',
    salt: 'a1c3e5f7091b2d4f6a8c0e2b4d6f8a1c',
    iterations: 100_000,
  },
  b: {
    hash: '767603ba2d42952ead0a5eaadc82d7e19deea9b4d5b812afe49b8d12b24eee4d',
    salt: 'b2d4f60a1c3e5f7091b2d4f6a8c0e2b4',
    iterations: 100_000,
  },
} as const

/** `0x` + SHA-256 de `ord_a_0001`; `orders-carts.test.ts` o recalcula. */
export const ORD_A_TX_HASH = '0xabb9c8ff9f82161d4bb79bdfffd9a60a9b94c46cc288311fe6845bfc4d966430'

/**
 * Credenciais e ids públicos da seed (docs/contracts.md §8). Os testes e2e importam daqui;
 * a senha em claro só existe neste objeto (a seed guarda apenas o hash).
 */
export const PUBLIC_FIXTURES = {
  users: {
    a: {
      id: 'usr_a',
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      email: 'ana@kurio.test',
      password: 'Ana@Kurio2026',
    },
    b: {
      id: 'usr_b',
      displayName: 'Beatriz Lima',
      username: 'beatrizlima',
      email: 'beatriz@kurio.test',
      password: 'Bia@Kurio2026',
    },
  },
  coupons: {
    percent: 'KURIO10',
    minSubtotal: 'MINT15',
    expired: 'EXPIRED20',
    invalid: 'NAOEXISTE',
  },
  referralCodes: ['KURIO-2026', 'GREENMINT', 'AMIGO-MINT'],
  orderIds: { aConfirmed: 'ord_a_0001' },
  nfts: {
    featured: 'nft_001',
    soldOutEdition: 'nft_002',
    polygon: 'nft_003',
    solana: 'nft_004',
    soldOut: 'nft_005',
    limitedStock: 'nft_006',
    precision: 'nft_007',
    notOffered: 'nft_008',
    missing: 'nft_999',
  },
} as const
