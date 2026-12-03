import * as z from 'zod'
import {
  DecimalStringSchema,
  EditionLabelSchema,
  IdSchema,
  ImageRefSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NonNegativeIntSchema,
  QuantitySchema,
  VersionSchema,
  CartVersionSchema,
} from './common'
import { WalletSelectionSchema } from './wallet'

export const QuoteIssueCodeSchema = z.enum([
  'PRICE_CHANGED',
  'OUT_OF_STOCK',
  'QUANTITY_EXCEEDS_AVAILABLE',
  'EDITION_UNAVAILABLE',
  'CHAIN_MISMATCH',
  'COUPON_EXPIRED',
  'COUPON_MIN_SUBTOTAL',
  'EMPTY_CART',
  'WALLET_REQUIRED',
])
export type QuoteIssueCode = z.infer<typeof QuoteIssueCodeSchema>

export const QuoteIssueSchema = z.object({
  code: QuoteIssueCodeSchema,
  severity: z.enum(['blocking', 'warning', 'info']),
  itemId: IdSchema.nullable(),

  target: z.enum(['line', 'wallet', 'cart']).optional(),
  message: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
})
export type QuoteIssue = z.infer<typeof QuoteIssueSchema>

export const QuoteLineSchema = z.object({
  itemId: IdSchema,
  nftId: IdSchema,
  editionId: IdSchema,
  nftVersion: VersionSchema,
  name: z.string(),
  editionLabel: EditionLabelSchema,
  image: ImageRefSchema,
  chain: NetworkSchema,
  quantity: QuantitySchema,
  unitPrice: DecimalStringSchema,
  lineTotal: DecimalStringSchema,
  available: NonNegativeIntSchema,
  issues: z.array(QuoteIssueSchema),
})
export type QuoteLine = z.infer<typeof QuoteLineSchema>

export const QuoteCouponSchema = z.object({
  code: z.string(),
  status: z.enum(['applied', 'expired', 'min_subtotal_not_met']),
  kind: z.enum(['percent', 'fixed']),
  value: z.string(),
})
export type QuoteCoupon = z.infer<typeof QuoteCouponSchema>

export const QuoteSchema = z.object({
  id: IdSchema,

  ownerKey: z.string(),
  cartVersion: CartVersionSchema,
  network: NetworkSchema.nullable(),
  walletId: IdSchema.nullable(),

  walletKey: z.string().nullable(),

  lines: z.array(QuoteLineSchema),
  subtotal: DecimalStringSchema,
  discount: DecimalStringSchema,
  networkFee: DecimalStringSchema,
  total: DecimalStringSchema,
  coupon: QuoteCouponSchema.nullable(),

  issues: z.array(QuoteIssueSchema),

  isPurchasable: z.boolean(),
  createdAt: IsoDateTimeSchema,

  expiresAt: IsoDateTimeSchema,

  hash: z.string().min(1),
})
export type Quote = z.infer<typeof QuoteSchema>

export const QuoteChangeSchema = z.object({
  itemId: IdSchema.nullable(),
  field: z.enum([
    'unitPrice',
    'available',
    'status',
    'quantity',
    'networkFee',
    'discount',
    'coupon',
    'cart',
  ]),
  from: z.union([z.string(), z.number(), z.null()]),
  to: z.union([z.string(), z.number(), z.null()]),
})
export type QuoteChange = z.infer<typeof QuoteChangeSchema>

export const QuoteStaleDetailsSchema = z.object({
  quote: QuoteSchema,
  changes: z.array(QuoteChangeSchema),
})
export type QuoteStaleDetails = z.infer<typeof QuoteStaleDetailsSchema>

export const QuoteNotPurchasableDetailsSchema = z.object({ issues: z.array(QuoteIssueSchema) })
export type QuoteNotPurchasableDetails = z.infer<typeof QuoteNotPurchasableDetailsSchema>

export const QuoteRequestSchema = z.object({
  network: NetworkSchema.optional(),
  wallet: WalletSelectionSchema.optional(),
})
export type QuoteRequest = z.infer<typeof QuoteRequestSchema>
