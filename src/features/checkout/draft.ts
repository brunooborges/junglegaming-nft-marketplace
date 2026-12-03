import * as z from 'zod'
import { CreateOrderRequestSchema, NetworkSchema, WalletTypeSchema } from '@/contracts'
import { createJsonStore, safeStorage, type StorageLike } from '@/lib/storage'
import { checkoutDraftKey } from '@/features/auth'
import { emptyForm, type CheckoutFormValues } from './form'
import type { Attempt } from './attempt'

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
