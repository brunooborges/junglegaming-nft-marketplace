import * as z from 'zod'
import { IdSchema } from '@/contracts'
import { INTENT_KEY } from '@/features/auth'
import { createJsonStore, safeStorage } from '@/lib/storage'

const FavoriteIntentSchema = z.object({
  type: z.literal('favorite'),
  nftId: IdSchema,
  redirect: z.string().min(1),
})
export type FavoriteIntent = z.infer<typeof FavoriteIntentSchema>

function intentStore() {
  return createJsonStore(safeStorage('session'), INTENT_KEY, FavoriteIntentSchema)
}

export function saveFavoriteIntent(intent: Omit<FavoriteIntent, 'type'>): void {
  intentStore().write({ type: 'favorite', ...intent })
}

export function takeFavoriteIntent(): FavoriteIntent | null {
  const store = intentStore()
  const intent = store.read()
  store.clear()
  return intent
}
