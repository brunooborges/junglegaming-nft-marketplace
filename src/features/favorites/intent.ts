import * as z from 'zod'
import { IdSchema } from '@/contracts'
import { INTENT_KEY } from '@/features/auth'
import { createJsonStore, safeStorage } from '@/lib/storage'

/**
 * Intenção pendente de favoritar (D2, ARCHITECTURE.md §8): o visitante clicou em "Favoritar", foi ao
 * login e, ao voltar à mesma página já autenticado, o favorito é aplicado. Vive em `sessionStorage`
 * (`kurio:intent`): morre com a aba, e o gerenciador de sessão a apaga no logout, na troca de usuário
 * e na expiração. `redirect` é o endereço da página no momento do clique.
 */

const FavoriteIntentSchema = z.object({
  type: z.literal('favorite'),
  nftId: IdSchema,
  redirect: z.string().min(1),
})
export type FavoriteIntent = z.infer<typeof FavoriteIntentSchema>

/** Criado a cada uso: `sessionStorage` pode estar bloqueado e o `safeStorage` nunca lança. */
function intentStore() {
  return createJsonStore(safeStorage('session'), INTENT_KEY, FavoriteIntentSchema)
}

export function saveFavoriteIntent(intent: Omit<FavoriteIntent, 'type'>): void {
  intentStore().write({ type: 'favorite', ...intent })
}

/** Lê e apaga: a intenção vale para uma única tentativa de login (ou nada, se estiver corrompida). */
export function takeFavoriteIntent(): FavoriteIntent | null {
  const store = intentStore()
  const intent = store.read()
  store.clear()
  return intent
}
