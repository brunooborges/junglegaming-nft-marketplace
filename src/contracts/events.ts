import * as z from 'zod'
import {
  DecimalStringSchema,
  EditionStatusSchema,
  IdSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NftStatusSchema,
  NonNegativeIntSchema,
  UnavailableReasonSchema,
  VersionSchema,
} from './common'
import {
  DeclineReasonSchema,
  OrderStatusSchema,
  RECEIPT_RULE,
  ReceiptSchema,
  isReceiptConsistent,
} from './order'

function envelope<T extends string, K extends string, P extends z.ZodType>(
  type: T,
  kind: K,
  payload: P,
) {
  return z.object({
    eventId: z.uuid(),
    type: z.literal(type),
    resource: z.object({ kind: z.literal(kind), id: IdSchema }),

    version: VersionSchema,
    occurredAt: IsoDateTimeSchema,

    userId: IdSchema.nullable(),
    payload,
  })
}

export const NftUpdatedEventSchema = envelope(
  'nft.updated',
  'nft',
  z.object({
    price: DecimalStringSchema,
    status: NftStatusSchema,
    totalAvailable: NonNegativeIntSchema,
    editions: z.array(
      z.object({
        id: IdSchema,
        price: DecimalStringSchema.nullable(),
        available: NonNegativeIntSchema,
        status: EditionStatusSchema,
        unavailableReason: UnavailableReasonSchema.nullable(),
      }),
    ),
    changed: z.array(z.enum(['price', 'availability'])),
    reason: z.enum(['price_changed', 'availability_changed', 'reserved', 'released', 'sold']),
  }),
)
export type NftUpdatedEvent = z.infer<typeof NftUpdatedEventSchema>

export const OrderUpdatedEventSchema = envelope(
  'order.updated',
  'order',
  z
    .object({
      status: OrderStatusSchema,
      updatedAt: IsoDateTimeSchema,
      declineReason: DeclineReasonSchema.nullable(),
      receipt: ReceiptSchema.nullable(),
    })
    .refine(isReceiptConsistent, RECEIPT_RULE),
)
export type OrderUpdatedEvent = z.infer<typeof OrderUpdatedEventSchema>

export const WalletDisconnectedEventSchema = envelope(
  'wallet.disconnected',
  'wallet-connection',
  z.object({
    walletId: IdSchema.nullable(),
    walletKey: z.string().min(1),
    network: NetworkSchema,
    reason: z.enum(['provider', 'timeout']),
    disconnectedAt: IsoDateTimeSchema,
  }),
)
export type WalletDisconnectedEvent = z.infer<typeof WalletDisconnectedEventSchema>

export const EVENT_TYPES = ['nft.updated', 'order.updated', 'wallet.disconnected'] as const
export type EventType = (typeof EVENT_TYPES)[number]

export const EventSchema = z.discriminatedUnion('type', [
  NftUpdatedEventSchema,
  OrderUpdatedEventSchema,
  WalletDisconnectedEventSchema,
])
export type AppEvent = z.infer<typeof EventSchema>
