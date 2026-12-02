import * as z from 'zod'
import { isPrivatePath, PATHS } from '@/lib/paths'
import { pathnameOf, sanitizeRedirect } from '@/lib/redirect'

/**
 * Search params de `/login` e `/register`. `redirect` só aceita caminho interno conhecido
 * (ARCHITECTURE.md §3): qualquer outra coisa vira `/`. `reason=expired` mostra o aviso de sessão
 * expirada. Valores inválidos são saneados, nunca viram erro de rota.
 */
export const authSearchSchema = z.object({
  redirect: z
    .string()
    .optional()
    .catch(undefined)
    .transform((value) => (value === undefined ? undefined : sanitizeRedirect(value))),
  reason: z.enum(['expired']).optional().catch(undefined),
})
export type AuthSearch = z.output<typeof authSearchSchema>

/**
 * Para onde vai quem fecha o diálogo sem entrar. Um `redirect` privado levaria de volta ao guard,
 * que reabriria o diálogo (laço): nesse caso vai para `/`.
 */
export function closeTarget(redirect: string | undefined): string {
  if (redirect === undefined) return PATHS.home
  return isPrivatePath(pathnameOf(redirect)) ? PATHS.home : redirect
}
