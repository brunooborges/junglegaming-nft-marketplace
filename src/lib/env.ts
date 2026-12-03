import * as z from 'zod'

export const DEFAULT_API_BASE_URL = '/api'

const BASE_URL_PATTERN = /^(\/(?!\/)\S*|https?:\/\/\S+)$/

const envSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === undefined || value === '' ? DEFAULT_API_BASE_URL : value))
    .pipe(
      z.string().regex(BASE_URL_PATTERN, {
        message: 'deve começar com "/" (ex.: /api) ou ser uma URL http(s)',
      }),
    ),

  VITE_ENABLE_MOCKS: z
    .string()
    .optional()
    .transform((value) => value === 'true'),

  VITE_SOCKET_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === undefined || value === '' ? undefined : value)),
})

export type Env = z.output<typeof envSchema>

export function parseEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw)
  if (!result.success) {
    throw new Error(`Variáveis de ambiente inválidas:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

export const env: Env = parseEnv(import.meta.env)
