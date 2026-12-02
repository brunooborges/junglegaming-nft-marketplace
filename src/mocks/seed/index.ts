import type { CollectionSlug } from '@/contracts'
import { SCHEMA_VERSION, type MockDbState } from '@/mocks/db/types'
import { mulberry32 } from '@/mocks/util/prng'
import { COLLECTIONS } from './collections'
import { COUPON_SEEDS, REFERRAL_CODE_SEEDS, SEED_PRNG_SEED, SEED_VERSION } from './constants'
import { hex40 } from './nft-factory'
import { buildGeneratedNfts } from './nfts-generated'
import { buildReferenceNfts } from './nfts-reference'
import { buildSeedCarts, buildSeedOrders } from './orders-carts'
import { buildFavorites, buildUsers, buildWallets } from './users'

function byId<T extends { id: string }>(items: readonly T[]): Record<string, T> {
  return Object.fromEntries(items.map((item) => [item.id, item]))
}

/**
 * Seed completa, pura e síncrona: a mesma chamada devolve sempre o mesmo estado, byte a byte
 * (PRNG mulberry32 com semente 42 e `SEED_EPOCH` fixo; nada usa `Date.now()`).
 */
export function buildSeed(): MockDbState {
  const rng = mulberry32(SEED_PRNG_SEED)
  const contracts = Object.fromEntries(
    COLLECTIONS.map((collection) => [collection.slug, hex40(rng)]),
  ) as Record<CollectionSlug, string>
  const nfts = byId([...buildReferenceNfts(contracts), ...buildGeneratedNfts(rng, contracts)])

  return {
    schemaVersion: SCHEMA_VERSION,
    seedVersion: SEED_VERSION,
    seq: { ord: 0, ci: 0, qt: 0, wc: 0, cart: 0, usr: 0, wal: 0 },
    nfts,
    users: byId(buildUsers()),
    sessions: {},
    favorites: buildFavorites(),
    carts: Object.fromEntries(buildSeedCarts().map((cart) => [cart.ownerKey, cart])),
    coupons: Object.fromEntries(COUPON_SEEDS.map((coupon) => [coupon.code, { ...coupon }])),
    referralCodes: [...REFERRAL_CODE_SEEDS],
    wallets: byId(buildWallets()),
    connections: {},
    quotes: {},
    orders: Object.fromEntries(buildSeedOrders(nfts).map((record) => [record.order.id, record])),
    idempotency: {},
  }
}

/** Serialização determinística do estado (o que vai para o `localStorage`). */
export function serializeState(state: MockDbState): string {
  return JSON.stringify(state)
}
