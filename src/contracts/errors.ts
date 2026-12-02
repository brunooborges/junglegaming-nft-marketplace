import * as z from 'zod'

/**
 * Envelope de erro e catálogo de códigos (docs/contracts.md §2).
 */

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_QUERY',
  'COUPON_INVALID',
  'COUPON_EXPIRED',
  'COUPON_MIN_SUBTOTAL',
  'IDEMPOTENCY_KEY_MISSING',
  'IDEMPOTENCY_KEY_INVALID',
  'QUOTE_PARAMS_MISMATCH',
  'AVATAR_TYPE',
  'AVATAR_TOO_LARGE',
  'INVALID_CREDENTIALS',
  'UNAUTHENTICATED',
  'SESSION_EXPIRED',
  'FORBIDDEN',
  'ORDER_FORBIDDEN',
  'WALLET_FORBIDDEN',
  'QUOTE_FORBIDDEN',
  'NOT_FOUND',
  'NFT_NOT_FOUND',
  'EDITION_NOT_FOUND',
  'CART_ITEM_NOT_FOUND',
  'ORDER_NOT_FOUND',
  'QUOTE_NOT_FOUND',
  'WALLET_NOT_FOUND',
  'CONNECTION_NOT_FOUND',
  'EMAIL_TAKEN',
  'USERNAME_TAKEN',
  'OUT_OF_STOCK',
  'QUANTITY_EXCEEDS_AVAILABLE',
  'EDITION_UNAVAILABLE',
  'CART_ITEM_LOCKED',
  'IDEMPOTENCY_KEY_REUSED',
  'QUOTE_STALE',
  'QUOTE_EXPIRED',
  'QUOTE_NOT_PURCHASABLE',
  'CHAIN_MISMATCH',
  'WALLET_REJECTED',
  'WALLET_DISCONNECTED',
  'WALLET_ROLE_TAKEN',
  'WALLET_ADDRESS_DUPLICATE',
  'PRIMARY_WALLET_REQUIRED',
  'ORDER_NOT_PENDING',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
] as const
export const ErrorCodeSchema = z.enum(ERROR_CODES)
export type ErrorCode = z.infer<typeof ErrorCodeSchema>

/**
 * Códigos gerados só pelo cliente (interceptor Axios), nunca enviados pelo servidor.
 * `UNKNOWN_ERROR` cobre respostas de erro fora do contrato (proxy, HTML, código desconhecido).
 */
export const CLIENT_ERROR_CODES = [
  'NETWORK_ERROR',
  'TIMEOUT',
  'ABORTED',
  'SCHEMA_MISMATCH',
  'UNKNOWN_ERROR',
] as const
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number]

export const FIELD_ERROR_CODES = [
  'REQUIRED',
  'INVALID_FORMAT',
  'TOO_SHORT',
  'TOO_LONG',
  'OUT_OF_RANGE',
  'WEAK_PASSWORD',
  'PASSWORDS_DO_NOT_MATCH',
  'SAME_AS_CURRENT',
  'INVALID_CURRENT_PASSWORD',
  'EMAIL_TAKEN',
  'USERNAME_TAKEN',
  'ENS_INVALID',
  'ADDRESS_INVALID',
  'REFERRAL_CODE_INVALID',
  'MISMATCH_WITH_QUOTE',
] as const
export const FieldErrorCodeSchema = z.enum(FIELD_ERROR_CODES)
export type FieldErrorCode = z.infer<typeof FieldErrorCodeSchema>

export const FieldErrorSchema = z.object({
  code: FieldErrorCodeSchema,
  message: z.string(),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
})
export type FieldError = z.infer<typeof FieldErrorSchema>

/** Chave = caminho com ponto: `email`, `collector.ensName`. */
export const FieldErrorsSchema = z.record(z.string(), z.array(FieldErrorSchema))
export type FieldErrors = z.infer<typeof FieldErrorsSchema>

export const ApiErrorBodySchema = z.object({
  error: z
    .object({
      code: ErrorCodeSchema,
      message: z.string(),
      status: z.number().int(),
      requestId: z.string(),
      fieldErrors: FieldErrorsSchema.optional(),
      details: z.record(z.string(), z.unknown()).optional(),
      retryAfterMs: z.number().int().min(0).optional(),
    })
    // `retryAfterMs` é obrigatório em 503 (docs/contracts.md §2).
    .refine((error) => error.status !== 503 || error.retryAfterMs !== undefined, {
      message: 'retryAfterMs é obrigatório em respostas 503',
      path: ['retryAfterMs'],
    }),
})
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>
