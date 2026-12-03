import * as z from 'zod'
import { isPrivatePath, PATHS } from '@/lib/paths'
import { pathnameOf, sanitizeRedirect } from '@/lib/redirect'

export const authSearchSchema = z.object({
  redirect: z
    .string()
    .optional()
    .catch(undefined)
    .transform((value) => (value === undefined ? undefined : sanitizeRedirect(value))),
  reason: z.enum(['expired']).optional().catch(undefined),
})
export type AuthSearch = z.output<typeof authSearchSchema>

export function closeTarget(redirect: string | undefined): string {
  if (redirect === undefined) return PATHS.home
  return isPrivatePath(pathnameOf(redirect)) ? PATHS.home : redirect
}
