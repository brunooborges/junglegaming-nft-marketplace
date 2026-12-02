import * as z from 'zod'
import {
  DisplayNameSchema,
  EmailSchema,
  EnsNameSchema,
  IdSchema,
  IsoDateTimeSchema,
  NicknameSchema,
  hasDefinedValue,
  PasswordSchema,
  UsernameSchema,
} from './common'

/** Perfil e senha (docs/contracts.md §3 "Conta" e §4.8). */

export const ProfileSchema = z.object({
  userId: IdSchema,
  displayName: z.string(),
  username: z.string(),
  email: z.string(),
  ensName: z.string(),
  walletNickname: z.string(),
  /** Data URL no mock (F4). */
  avatarUrl: z.string().nullable(),
  updatedAt: IsoDateTimeSchema,
})
export type Profile = z.infer<typeof ProfileSchema>

/** PRF-2: ao menos um campo. */
export const UpdateProfileRequestSchema = z
  .object({
    displayName: DisplayNameSchema,
    username: UsernameSchema,
    email: EmailSchema,
    ensName: EnsNameSchema,
    walletNickname: NicknameSchema,
  })
  .partial()
  .refine(hasDefinedValue, { message: 'Informe ao menos um campo' })
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>

/** PRF-5. A confirmação da nova senha é validada só no cliente. */
export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: PasswordSchema,
})
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>
