import * as z from 'zod'
import { DecimalStringSchema, IdSchema, NetworkSchema, NonNegativeIntSchema } from './common'
import { QuoteNotPurchasableDetailsSchema, QuoteStaleDetailsSchema } from './quote'

/**
 * `details` tipado por código de erro (docs/contracts.md §2). O envelope guarda `details` como
 * `Record<string, unknown>`; `parseErrorDetails` devolve a forma tipada ou `null`.
 */

/** 409 `QUANTITY_EXCEEDS_AVAILABLE`. */
export const QuantityExceedsAvailableDetailsSchema = z.object({
  available: NonNegativeIntSchema,
  maxPerOrder: z.number().int().min(1),
  inCart: NonNegativeIntSchema,
})
export type QuantityExceedsAvailableDetails = z.infer<typeof QuantityExceedsAvailableDetailsSchema>

/** 409 `CHAIN_MISMATCH` (D1). */
export const ChainMismatchDetailsSchema = z.object({
  network: NetworkSchema,
  walletNetwork: NetworkSchema,
  itemIds: z.array(IdSchema),
})
export type ChainMismatchDetails = z.infer<typeof ChainMismatchDetailsSchema>

/** 400 `COUPON_MIN_SUBTOTAL`. */
export const CouponMinSubtotalDetailsSchema = z.object({ minSubtotal: DecimalStringSchema })
export type CouponMinSubtotalDetails = z.infer<typeof CouponMinSubtotalDetailsSchema>

const DETAILS_SCHEMAS = {
  QUANTITY_EXCEEDS_AVAILABLE: QuantityExceedsAvailableDetailsSchema,
  CHAIN_MISMATCH: ChainMismatchDetailsSchema,
  COUPON_MIN_SUBTOTAL: CouponMinSubtotalDetailsSchema,
  QUOTE_STALE: QuoteStaleDetailsSchema,
  QUOTE_NOT_PURCHASABLE: QuoteNotPurchasableDetailsSchema,
} as const

/** Códigos de erro cujo `details` tem forma definida pelo contrato. */
export type ErrorDetailsCode = keyof typeof DETAILS_SCHEMAS
export type ErrorDetails<C extends ErrorDetailsCode> = z.output<(typeof DETAILS_SCHEMAS)[C]>

/** `details` tipado para `code`, ou `null` se ausente ou fora da forma do contrato. */
export function parseErrorDetails<C extends ErrorDetailsCode>(
  code: C,
  details: unknown,
): ErrorDetails<C> | null {
  const result = DETAILS_SCHEMAS[code].safeParse(details)
  return result.success ? (result.data as ErrorDetails<C>) : null
}
