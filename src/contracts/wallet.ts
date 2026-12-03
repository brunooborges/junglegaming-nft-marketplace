import * as z from 'zod'
import {
  DisplayNameSchema,
  EmailSchema,
  ENS_NAME_PATTERN,
  EnsNameSchema,
  IdSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NicknameSchema,
  hasDefinedValue,
  ProfileNameSchema,
  ReferralCodeSchema,
  VersionSchema,
  WalletTypeSchema,
  type Network,
} from './common'

/** Carteiras, conexão simulada e seleção de carteira (docs/contracts.md §3, §4.6, §4.9). */

const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/** ethereum/polygon: `0x` + 40 hex; solana: base58 de 32 a 44 caracteres. */
export function isValidWalletAddress(network: Network, address: string): boolean {
  return (network === 'solana' ? SOLANA_ADDRESS : EVM_ADDRESS).test(address)
}

// ---- Leitura (resposta): tipos do contrato, sem as regras de formulário

export const WalletFieldsSchema = z.object({
  displayName: z.string(),
  nickname: z.string(),
  network: NetworkSchema,
  profileName: z.string(),
  address: z.string(),
  secondaryEnsOrAddress: z.string().nullable(),
  walletType: WalletTypeSchema,
  referralCode: z.string(),
  email: z.string(),
  /** Obrigatório (docs/contracts.md §3). */
  ensName: z.string(),
})
export type WalletFields = z.infer<typeof WalletFieldsSchema>

export const WalletRoleSchema = z.enum(['primary', 'secondary'])
export type WalletRole = z.infer<typeof WalletRoleSchema>

export const WalletSchema = WalletFieldsSchema.extend({
  id: IdSchema,
  role: WalletRoleSchema,
  /** Só secundária; quando `true` os campos espelham a principal na leitura. */
  sameAsPrimary: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type Wallet = z.infer<typeof WalletSchema>

/** 0..2 carteiras, principal primeiro. */
export const WalletListSchema = z.object({ items: z.array(WalletSchema).max(2) })
export type WalletList = z.infer<typeof WalletListSchema>

export const WalletConnectionSchema = z.object({
  id: IdSchema,
  walletId: IdSchema.nullable(),
  /** `walletId` (salva) ou `oneoff:<network>:<address>`. */
  walletKey: z.string().min(1),
  address: z.string(),
  network: NetworkSchema,
  status: z.enum(['connected', 'disconnected']),
  disconnectReason: z.enum(['user', 'provider', 'timeout']).nullable(),
  connectedAt: IsoDateTimeSchema,
  disconnectedAt: IsoDateTimeSchema.nullable(),
  version: VersionSchema,
})
export type WalletConnection = z.infer<typeof WalletConnectionSchema>

// ---- Escrita (requisição): regras de campo (docs/contracts.md §3, tabela de validação)

/** `secondaryEnsOrAddress` é opcional (§3): omitido ou `null`. O formulário mapeia `""` para `null`. */
const walletFieldRules = {
  displayName: DisplayNameSchema,
  nickname: NicknameSchema,
  network: NetworkSchema,
  profileName: ProfileNameSchema,
  address: z.string().min(1),
  secondaryEnsOrAddress: z.string().nullish(),
  walletType: WalletTypeSchema,
  referralCode: ReferralCodeSchema,
  email: EmailSchema,
  ensName: EnsNameSchema,
}

interface AddressCheckInput {
  network?: Network | undefined
  address?: string | undefined
  secondaryEnsOrAddress?: string | null | undefined
}

/** O endereço depende da rede, então a regra é cruzada (ADDRESS_INVALID). */
function checkAddresses(value: AddressCheckInput, ctx: z.RefinementCtx): void {
  const { network, address, secondaryEnsOrAddress } = value
  if (network === undefined) return
  if (address !== undefined && !isValidWalletAddress(network, address)) {
    ctx.addIssue({ code: 'custom', message: 'ADDRESS_INVALID', path: ['address'] })
  }
  if (
    secondaryEnsOrAddress != null &&
    !ENS_NAME_PATTERN.test(secondaryEnsOrAddress) &&
    !isValidWalletAddress(network, secondaryEnsOrAddress)
  ) {
    ctx.addIssue({ code: 'custom', message: 'ADDRESS_INVALID', path: ['secondaryEnsOrAddress'] })
  }
}

/** Campos de carteira de uma requisição (WAL-2 e carteira avulsa). */
export const WalletFieldsInputSchema = z.object(walletFieldRules).superRefine(checkAddresses)

const CreateFullWalletSchema = z
  .object({
    role: WalletRoleSchema,
    sameAsPrimary: z.literal(false).optional(),
    ...walletFieldRules,
  })
  .superRefine(checkAddresses)

const CreateMirroredWalletSchema = z.strictObject({
  role: z.literal('secondary'),
  sameAsPrimary: z.literal(true),
})

export const CreateWalletRequestSchema = z.union([
  CreateFullWalletSchema,
  CreateMirroredWalletSchema,
])
export type CreateWalletRequest = z.infer<typeof CreateWalletRequestSchema>

/** `role` é imutável: enviar `role` falha (chave desconhecida). */
const UpdateWalletFieldsSchema = z
  .strictObject(walletFieldRules)
  .partial()
  .refine(hasDefinedValue, { message: 'Informe ao menos um campo' })
  .superRefine(checkAddresses)

/** `sameAsPrimary: false` exige todos os `WalletFields` (docs/contracts.md §4.9). */
const UnmirrorWalletSchema = z
  .strictObject({ sameAsPrimary: z.literal(false), ...walletFieldRules })
  .superRefine(checkAddresses)

export const UpdateWalletRequestSchema = z.union([
  z.strictObject({ sameAsPrimary: z.literal(true) }),
  UnmirrorWalletSchema,
  UpdateWalletFieldsSchema,
])
export type UpdateWalletRequest = z.infer<typeof UpdateWalletRequestSchema>

/**
 * Carteira cadastrada (campos travados) ou avulsa (validada como WAL-2, não é salva).
 * A mesma seleção vai para QUOTE-1, WC-1 e ORD-1.
 */
export const WalletSelectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('saved'), walletId: IdSchema }),
  z.object({ kind: z.literal('oneOff'), wallet: WalletFieldsInputSchema }),
])
export type WalletSelection = z.infer<typeof WalletSelectionSchema>

/** WC-1. */
export const CreateWalletConnectionRequestSchema = z.object({ wallet: WalletSelectionSchema })
export type CreateWalletConnectionRequest = z.infer<typeof CreateWalletConnectionRequestSchema>
