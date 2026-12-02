import * as z from 'zod'

/**
 * Primitivos compartilhados dos contratos (docs/contracts.md §1 e §3).
 * Este módulo depende somente de `zod`.
 */

// ---- Dinheiro, datas, ids

/** ETH como string decimal, até 18 casas. Nunca `number` no transporte. */
export const DECIMAL_STRING_PATTERN = /^(0|[1-9]\d*)(\.\d{1,18})?$/
export const DecimalStringSchema = z.string().regex(DECIMAL_STRING_PATTERN)
export type DecimalString = z.infer<typeof DecimalStringSchema>

/** ISO-8601 UTC com milissegundos e `Z`. */
export const IsoDateTimeSchema = z.iso.datetime({ precision: 3 })

/** IDs são opacos: o cliente nunca interpreta o prefixo. */
export const IdSchema = z.string().min(1)

/** Quantidades inteiras 1..99. */
export const QuantitySchema = z.number().int().min(1).max(99)

/** `version` de NFT, Order e WalletConnection (≥ 1). */
export const VersionSchema = z.number().int().min(1)
/** `version` do carrinho (0 = inexistente). */
export const CartVersionSchema = z.number().int().min(0)

const NonNegativeIntSchema = z.number().int().min(0)
export { NonNegativeIntSchema }

// ---- Enumerações de domínio

export const NETWORKS = ['ethereum', 'polygon', 'solana'] as const
export const NetworkSchema = z.enum(NETWORKS)
export type Network = z.infer<typeof NetworkSchema>

export const COLLECTION_SLUGS = [
  'arte-digital',
  'fotografia',
  'musica',
  'arte-3d',
  'colecionaveis',
  'generativo',
  'jogos',
  'assinaturas',
  'utilidade',
] as const
export const CollectionSlugSchema = z.enum(COLLECTION_SLUGS)
export type CollectionSlug = z.infer<typeof CollectionSlugSchema>

export const EDITION_LABELS = ['1/1', '1/10', '1/50', 'ABERTA'] as const
export const EditionLabelSchema = z.enum(EDITION_LABELS)
export type EditionLabel = z.infer<typeof EditionLabelSchema>

export const EditionStatusSchema = z.enum(['available', 'sold_out', 'unavailable'])
export type EditionStatus = z.infer<typeof EditionStatusSchema>

export const UnavailableReasonSchema = z.enum(['NOT_OFFERED', 'PAUSED'])
export type UnavailableReason = z.infer<typeof UnavailableReasonSchema>

export const NftStatusSchema = z.enum(['available', 'sold_out'])
export type NftStatus = z.infer<typeof NftStatusSchema>

export const WALLET_TYPES = ['metamask', 'walletconnect', 'coinbase'] as const
export const WalletTypeSchema = z.enum(WALLET_TYPES)
export type WalletType = z.infer<typeof WalletTypeSchema>

export const ImageRefSchema = z.object({
  src: z.string().min(1),
  alt: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})
export type ImageRef = z.infer<typeof ImageRefSchema>

// ---- Paginação

export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: NonNegativeIntSchema,
    totalPages: NonNegativeIntSchema,
  })
}
export interface Page<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

/** Para os refines de "ao menos um campo": chaves com valor `undefined` não contam. */
export function hasDefinedValue(fields: object): boolean {
  return Object.values(fields as Record<string, unknown>).some((value) => value !== undefined)
}

// ---- Regras de campo de formulário (cliente e servidor), docs/contracts.md §3

export const DisplayNameSchema = z.string().trim().min(2).max(50)
export const ProfileNameSchema = z.string().trim().min(2).max(50)
export const UsernameSchema = z.string().regex(/^[a-z0-9_.]{3,30}$/)
export const EmailSchema = z.email().max(254).toLowerCase()
/** 8–72 caracteres, ≥ 1 letra e ≥ 1 dígito (senão `WEAK_PASSWORD`). */
export const PasswordSchema = z
  .string()
  .min(8)
  .max(72)
  .regex(/[A-Za-z]/)
  .regex(/\d/)
export const ENS_NAME_PATTERN = /^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?\.eth$/
export const EnsNameSchema = z.string().regex(ENS_NAME_PATTERN)
export const ReferralCodeSchema = z.string().regex(/^[A-Z0-9-]{4,20}$/)
export const NicknameSchema = z.string().trim().min(2).max(30)
export const NoteSchema = z.string().max(500)
export const CouponCodeSchema = z.string().trim().toUpperCase().min(3).max(20)
