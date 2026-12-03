import * as z from 'zod'
import {
  DecimalStringSchema,
  DisplayNameSchema,
  EditionLabelSchema,
  EmailSchema,
  EnsNameSchema,
  IdSchema,
  ImageRefSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NoteSchema,
  NonNegativeIntSchema,
  ProfileNameSchema,
  QuantitySchema,
  ReferralCodeSchema,
  UsernameSchema,
  VersionSchema,
  WalletTypeSchema,
} from './common'
import { WalletRoleSchema, WalletSelectionSchema } from './wallet'

/** Pedidos (docs/contracts.md §3 "Pedidos" e §4.7). */

/** Campos do coletor; os campos de carteira vêm de `WalletSelection`. */
export const CollectorSchema = z.object({
  displayName: DisplayNameSchema,
  username: UsernameSchema,
  profileName: ProfileNameSchema,
  email: EmailSchema,
  ensName: EnsNameSchema,
  referralCode: ReferralCodeSchema,
  note: NoteSchema.optional(),
})
export type Collector = z.infer<typeof CollectorSchema>

export const OrderStatusSchema = z.enum(['pending', 'confirmed', 'declined'])
export type OrderStatus = z.infer<typeof OrderStatusSchema>

export const DeclineReasonSchema = z.enum([
  'insufficient_funds',
  'signature_rejected',
  'risk_declined',
])
export type DeclineReason = z.infer<typeof DeclineReasonSchema>

/** Snapshot imutável. */
export const OrderItemSchema = z.object({
  cartItemId: IdSchema,
  nftId: IdSchema,
  editionId: IdSchema,
  name: z.string(),
  editionLabel: EditionLabelSchema,
  image: ImageRefSchema,
  chain: NetworkSchema,
  quantity: QuantitySchema,
  unitPrice: DecimalStringSchema,
  lineTotal: DecimalStringSchema,
})
export type OrderItem = z.infer<typeof OrderItemSchema>

export const TX_HASH_PATTERN = /^0x[a-fA-F0-9]{64}$/

export const ReceiptSchema = z.object({
  /** `0x` + 64 hex determinístico (SHA-256 do orderId). */
  txHash: z.string().regex(TX_HASH_PATTERN),
  /** `/explorer/tx/<txHash>`; o app não tem essa rota (o hash é texto no recibo). */
  explorerPath: z.string().min(1),
  blockNumber: NonNegativeIntSchema,
  confirmedAt: IsoDateTimeSchema,
})
export type Receipt = z.infer<typeof ReceiptSchema>

/** `receipt` não-nulo se e somente se `status = 'confirmed'` (pedido e evento `order.updated`). */
export function isReceiptConsistent(value: {
  status: OrderStatus
  receipt: Receipt | null
}): boolean {
  return (value.status === 'confirmed') === (value.receipt !== null)
}
export const RECEIPT_RULE = {
  message: 'receipt é obrigatório se e somente se o pedido está confirmado',
  path: ['receipt'],
}

export const OrderSchema = z
  .object({
    id: IdSchema,
    userId: IdSchema,
    status: OrderStatusSchema,
    /** 1 pendente, 2 terminal. */
    version: VersionSchema,
    quoteId: IdSchema,
    network: NetworkSchema,
    wallet: z.object({
      id: IdSchema,
      role: WalletRoleSchema,
      nickname: z.string(),
      address: z.string(),
      walletType: WalletTypeSchema,
    }),
    // O snapshot guarda o que foi enviado; as regras de formulário valem na entrada.
    collector: z.object({
      displayName: z.string(),
      username: z.string(),
      profileName: z.string(),
      email: z.string(),
      ensName: z.string(),
      referralCode: z.string(),
      note: z.string().optional(),
    }),
    items: z.array(OrderItemSchema),
    subtotal: DecimalStringSchema,
    discount: DecimalStringSchema,
    networkFee: DecimalStringSchema,
    total: DecimalStringSchema,
    coupon: z.object({ code: z.string(), discount: DecimalStringSchema }).nullable(),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
    settledAt: IsoDateTimeSchema.nullable(),
    declineReason: DeclineReasonSchema.nullable(),
    /** Não-nulo se e somente se `status = 'confirmed'`. */
    receipt: ReceiptSchema.nullable(),
  })
  .refine(isReceiptConsistent, RECEIPT_RULE)
export type Order = z.infer<typeof OrderSchema>

/** ORD-3. */
export const OrderListSchema = z.object({ items: z.array(OrderSchema) })
export type OrderList = z.infer<typeof OrderListSchema>

export const DEFAULT_ORDER_LIST_LIMIT = 20
export const OrderListQuerySchema = z.object({
  status: OrderStatusSchema.optional(),
  txHash: z.string().regex(TX_HASH_PATTERN).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(DEFAULT_ORDER_LIST_LIMIT),
})
export type OrderListQuery = z.output<typeof OrderListQuerySchema>

/** ORD-1. A `Idempotency-Key` vai em cabeçalho, não no corpo. */
export const CreateOrderRequestSchema = z.object({
  quoteId: IdSchema,
  wallet: WalletSelectionSchema,
  connectionId: IdSchema,
  network: NetworkSchema,
  collector: CollectorSchema,
})
export type CreateOrderRequest = z.infer<typeof CreateOrderRequestSchema>
