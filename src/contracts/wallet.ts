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

const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function isValidWalletAddress(network: Network, address: string): boolean {
  return (network === 'solana' ? SOLANA_ADDRESS : EVM_ADDRESS).test(address)
}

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

  ensName: z.string(),
})
export type WalletFields = z.infer<typeof WalletFieldsSchema>

export const WalletRoleSchema = z.enum(['primary', 'secondary'])
export type WalletRole = z.infer<typeof WalletRoleSchema>

export const WalletSchema = WalletFieldsSchema.extend({
  id: IdSchema,
  role: WalletRoleSchema,

  sameAsPrimary: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type Wallet = z.infer<typeof WalletSchema>

export const WalletListSchema = z.object({ items: z.array(WalletSchema).max(2) })
export type WalletList = z.infer<typeof WalletListSchema>

export const WalletConnectionSchema = z.object({
  id: IdSchema,
  walletId: IdSchema.nullable(),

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

const UpdateWalletFieldsSchema = z
  .strictObject(walletFieldRules)
  .partial()
  .refine(hasDefinedValue, { message: 'Informe ao menos um campo' })
  .superRefine(checkAddresses)

const UnmirrorWalletSchema = z
  .strictObject({ sameAsPrimary: z.literal(false), ...walletFieldRules })
  .superRefine(checkAddresses)

export const UpdateWalletRequestSchema = z.union([
  z.strictObject({ sameAsPrimary: z.literal(true) }),
  UnmirrorWalletSchema,
  UpdateWalletFieldsSchema,
])
export type UpdateWalletRequest = z.infer<typeof UpdateWalletRequestSchema>

export const WalletSelectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('saved'), walletId: IdSchema }),
  z.object({ kind: z.literal('oneOff'), wallet: WalletFieldsInputSchema }),
])
export type WalletSelection = z.infer<typeof WalletSelectionSchema>

export const CreateWalletConnectionRequestSchema = z.object({ wallet: WalletSelectionSchema })
export type CreateWalletConnectionRequest = z.infer<typeof CreateWalletConnectionRequestSchema>
