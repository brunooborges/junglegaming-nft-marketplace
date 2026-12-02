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

/**
 * Eventos Socket.IO (docs/contracts.md §6). Nome do evento no Socket.IO = `type`;
 * argumento único = envelope.
 */

function envelope<T extends string, K extends string, P extends z.ZodType>(
  type: T,
  kind: K,
  payload: P,
) {
  return z.object({
    /** uuid v4; um reenvio duplicado mantém o MESMO `eventId`. */
    eventId: z.uuid(),
    type: z.literal(type),
    resource: z.object({ kind: z.literal(kind), id: IdSchema }),
    /** `version` do recurso APÓS a mudança (mesmo contador do REST). */
    version: VersionSchema,
    occurredAt: IsoDateTimeSchema,
    /** `null` = público; senão, dono do recurso. */
    userId: IdSchema.nullable(),
    payload,
  })
}

/** Snapshot completo dos campos mutáveis: aplicar = substituir. */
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

/** Primeira regra de aceitação no cliente: validação Zod (inválido → descarta). */
export const EventSchema = z.discriminatedUnion('type', [
  NftUpdatedEventSchema,
  OrderUpdatedEventSchema,
  WalletDisconnectedEventSchema,
])
export type AppEvent = z.infer<typeof EventSchema>
