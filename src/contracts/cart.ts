import * as z from 'zod'
import {
  CartVersionSchema,
  CouponCodeSchema,
  DecimalStringSchema,
  EditionLabelSchema,
  IdSchema,
  ImageRefSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NonNegativeIntSchema,
  QuantitySchema,
  VersionSchema,
} from './common'

/** Carrinho (docs/contracts.md §3 "Carrinho" e §4.4). */

export const CartIssueCodeSchema = z.enum([
  'PRICE_CHANGED',
  'OUT_OF_STOCK',
  'QUANTITY_EXCEEDS_AVAILABLE',
  'EDITION_UNAVAILABLE',
])
export type CartIssueCode = z.infer<typeof CartIssueCodeSchema>

export const CartIssueSchema = z.object({
  code: CartIssueCodeSchema,
  message: z.string(),
  details: z
    .object({
      from: DecimalStringSchema.optional(),
      to: DecimalStringSchema.optional(),
      available: NonNegativeIntSchema.optional(),
    })
    .optional(),
})
export type CartIssue = z.infer<typeof CartIssueSchema>

export const CartItemSchema = z.object({
  id: IdSchema,
  nftId: IdSchema,
  editionId: IdSchema,
  quantity: QuantitySchema,
  nft: z.object({
    name: z.string(),
    image: ImageRefSchema,
    chain: NetworkSchema,
    collectionName: z.string(),
    version: VersionSchema,
  }),
  edition: z.object({ label: EditionLabelSchema, maxPerOrder: z.number().int().min(1) }),
  /** Preço atual da edição. */
  unitPrice: DecimalStringSchema.nullable(),
  /** Preço no momento da inclusão. */
  priceAtAdd: DecimalStringSchema,
  /** Estoque atual da edição. */
  available: NonNegativeIntSchema,
  /** Linha em pedido pendente: não editável. */
  lockedByOrderId: IdSchema.nullable(),
  /** Calculadas no servidor a cada leitura; linhas travadas não geram issues. */
  issues: z.array(CartIssueSchema),
  addedAt: IsoDateTimeSchema,
})
export type CartItem = z.infer<typeof CartItemSchema>

export const CartSchema = z.object({
  id: IdSchema,
  owner: z.object({ type: z.enum(['user', 'guest']), id: IdSchema }),
  /** Ordem: `addedAt` crescente. */
  items: z.array(CartItemSchema),
  couponCode: z.string().nullable(),
  /** Soma das quantidades. */
  itemCount: NonNegativeIntSchema,
  /** 0 = carrinho inexistente. */
  version: CartVersionSchema,
  updatedAt: IsoDateTimeSchema,
})
export type Cart = z.infer<typeof CartSchema>

export const MergeAdjustmentSchema = z.object({
  itemId: IdSchema,
  requested: NonNegativeIntSchema,
  applied: NonNegativeIntSchema,
  reason: z.enum(['CLAMPED_TO_STOCK', 'CLAMPED_TO_MAX_PER_ORDER', 'OUT_OF_STOCK']),
})
export type MergeAdjustment = z.infer<typeof MergeAdjustmentSchema>

export const MergeResultSchema = z.object({
  cart: CartSchema,
  adjustments: z.array(MergeAdjustmentSchema),
})
export type MergeResult = z.infer<typeof MergeResultSchema>

// ---- Requisições

export const AddCartItemRequestSchema = z.object({
  nftId: IdSchema,
  editionId: IdSchema,
  quantity: QuantitySchema,
})
export type AddCartItemRequest = z.infer<typeof AddCartItemRequestSchema>

/** `quantity` mínimo 1: para remover use `DELETE`. */
export const UpdateCartItemRequestSchema = z.object({ quantity: QuantitySchema })
export type UpdateCartItemRequest = z.infer<typeof UpdateCartItemRequestSchema>

export const ApplyCouponRequestSchema = z.object({ code: CouponCodeSchema })
export type ApplyCouponRequest = z.infer<typeof ApplyCouponRequestSchema>
