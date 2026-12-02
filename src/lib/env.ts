import * as z from 'zod'

/**
 * `import.meta.env` validado com Zod. Falha cedo (com mensagem clara) se uma variável estiver
 * malformada, em vez de produzir requisições para um endereço inválido.
 *
 * ATENÇÃO: `src/main.tsx` NÃO usa `env.VITE_ENABLE_MOCKS`. Lá a condição precisa ser o literal
 * `import.meta.env.VITE_ENABLE_MOCKS === 'true'` em volta do `import('@/mocks/enable')`: só assim o
 * Vite resolve a condição no build e o chunk do MSW fica fora do bundle de produção. Um objeto
 * calculado em tempo de execução, como este, não permite essa eliminação.
 */

export const DEFAULT_API_BASE_URL = '/api'

const BASE_URL_PATTERN = /^(\/(?!\/)\S*|https?:\/\/\S+)$/

const envSchema = z.object({
  /** Caminho absoluto (`/api`) ou URL http(s). Vazio ou ausente → `/api`. */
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
  /** Verdadeiro somente para o texto exato `'true'`. */
  VITE_ENABLE_MOCKS: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  /** Vazio → `undefined` (o socket usa a origem da página). */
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
