import * as z from 'zod'
import {
  AvatarUrlSchema,
  EmailSchema,
  IdSchema,
  IsoDateTimeSchema,
  PasswordSchema,
  UsernameSchema,
} from './common'

export const UserSchema = z.object({
  id: IdSchema,
  email: z.string(),
  displayName: z.string(),
  username: z.string(),
  avatarUrl: AvatarUrlSchema.nullable(),
})
export type User = z.infer<typeof UserSchema>

export const SessionSchema = z.object({
  token: z.string().min(1),
  userId: IdSchema,
  issuedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
})
export type Session = z.infer<typeof SessionSchema>

export const AuthResponseSchema = z.object({ user: UserSchema, session: SessionSchema })
export type AuthResponse = z.infer<typeof AuthResponseSchema>

export const RegisterRequestSchema = z.object({
  username: UsernameSchema,
  email: EmailSchema,
  password: PasswordSchema,
})
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>

export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1),
})
export type LoginRequest = z.infer<typeof LoginRequestSchema>
