import * as z from 'zod'
import {
  AvatarUrlSchema,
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

export const ProfileSchema = z.object({
  userId: IdSchema,
  displayName: z.string(),
  username: z.string(),
  email: z.string(),
  ensName: z.string(),
  walletNickname: z.string(),

  avatarUrl: AvatarUrlSchema.nullable(),
  updatedAt: IsoDateTimeSchema,
})
export type Profile = z.infer<typeof ProfileSchema>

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

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: PasswordSchema,
})
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>
