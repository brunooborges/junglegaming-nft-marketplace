import * as z from 'zod'
import { EmailSchema, IdSchema, IsoDateTimeSchema, PasswordSchema, UsernameSchema } from './common'

/** Sessão e conta (docs/contracts.md §3 "Conta" e §4.1). */

export const UserSchema = z.object({
  id: IdSchema,
  email: z.string(),
  displayName: z.string(),
  username: z.string(),
  avatarUrl: z.string().nullable(),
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

/**
 * "Confirmar senha" é validado só no cliente (`PASSWORDS_DO_NOT_MATCH`) e não faz parte do corpo.
 * `displayName` inicial = `username` (definido pelo servidor).
 */
export const RegisterRequestSchema = z.object({
  username: UsernameSchema,
  email: EmailSchema,
  password: PasswordSchema,
})
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>

/** Login não aplica a regra de força: credenciais antigas continuam válidas. */
export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1),
})
export type LoginRequest = z.infer<typeof LoginRequestSchema>
