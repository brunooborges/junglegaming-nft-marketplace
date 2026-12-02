import * as z from 'zod'
import { CreateOrderRequestSchema, NetworkSchema, WalletTypeSchema } from '@/contracts'
import { createJsonStore, safeStorage, type StorageLike } from '@/lib/storage'
import { checkoutDraftKey } from '@/features/auth'
import { emptyForm, type CheckoutFormValues } from './form'
import type { Attempt } from './attempt'

/**
 * Rascunho do checkout em `sessionStorage['kurio:checkout:<userId>']` (ARCHITECTURE.md §8): sobrevive a
 * refresh e à expiração de sessão (o gerenciador de sessão só o apaga em logout, troca de usuário ou
 * login de outro usuário). Guarda o formulário, a escolha de carteira e a tentativa de pedido (chave de
 * idempotência + corpo congelado, docs/contracts.md §5.1).
 */

const FormSchema = z.object({
  displayName: z.string(),
  username: z.string(),
  profileName: z.string(),
  email: z.string(),
  ensName: z.string(),
  referralCode: z.string(),
  note: z.string(),
  network: z.union([NetworkSchema, z.literal('')]),
  address: z.string(),
  secondaryEnsOrAddress: z.string(),
  walletType: z.union([WalletTypeSchema, z.literal('')]),
})

const AttemptSchema = z.object({
  idempotencyKey: z.string().min(1),
  quoteId: z.string().min(1),
  quoteHash: z.string().min(1),
  state: z.enum(['review', 'submitted', 'resolved']),
  orderId: z.string().nullable(),
  request: CreateOrderRequestSchema.nullable(),
})

/** `walletId`: carteira cadastrada escolhida; `useOther`: "Usar outra carteira?" (avulsa, D5). */
const DraftSchema = z.object({
  version: z.literal(1),
  form: FormSchema,
  walletId: z.string().nullable(),
  useOther: z.boolean(),
  attempt: AttemptSchema.nullable(),
})

export interface CheckoutDraft {
  version: 1
  form: CheckoutFormValues
  walletId: string | null
  useOther: boolean
  attempt: Attempt | null
}

export function emptyDraft(): CheckoutDraft {
  return { version: 1, form: emptyForm(), walletId: null, useOther: false, attempt: null }
}

export interface DraftStore {
  read: () => CheckoutDraft | null
  write: (draft: CheckoutDraft) => void
  clear: () => void
}

/** Sempre por usuário: o rascunho de A nunca é lido por B. Leitura e escrita nunca lançam. */
export function createDraftStore(
  userId: string,
  storage: StorageLike | null = safeStorage('session'),
): DraftStore {
  const store = createJsonStore(storage, checkoutDraftKey(userId), DraftSchema)
  return {
    read: () => store.read(),
    write: (draft) => {
      store.write(draft)
    },
    clear: () => {
      store.clear()
    },
  }
}
