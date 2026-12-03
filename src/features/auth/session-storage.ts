import * as z from 'zod'
import { IdSchema, IsoDateTimeSchema } from '@/contracts'
import { uuid as randomUuid } from '@/lib/ids'
import { createJsonStore, type StorageLike } from '@/lib/storage'

export const SESSION_KEY = 'kurio:session'
export const GUEST_ID_KEY = 'kurio:guestId'
export const MERGE_PENDING_KEY = 'kurio:mergePending'
export const INTENT_KEY = 'kurio:intent'
export const checkoutDraftKey = (userId: string): string => `kurio:checkout:${userId}`

const StoredSessionSchema = z.object({
  token: z.string().min(1),
  userId: IdSchema,
  expiresAt: IsoDateTimeSchema,
})
export type StoredSession = z.infer<typeof StoredSessionSchema>

const MergePendingSchema = z.object({ userId: IdSchema })
export type MergePending = z.infer<typeof MergePendingSchema>

const GuestIdSchema = z.uuid()

export interface SessionStorageDeps {
  local: StorageLike | null
  session: StorageLike | null
  uuid?: () => string
}

export interface SessionStorage {
  readSession: () => StoredSession | null
  writeSession: (session: StoredSession) => void
  clearSession: () => void

  getGuestId: () => string

  rotateGuestId: () => string
  readMergePending: () => MergePending | null
  setMergePending: (userId: string) => void
  clearMergePending: () => void
  clearCheckoutDraft: (userId: string) => void
  clearIntent: () => void
}

function tryRemove(storage: StorageLike | null, key: string): void {
  try {
    storage?.removeItem(key)
  } catch {}
}

export function createSessionStorage(deps: SessionStorageDeps): SessionStorage {
  const { local, session } = deps
  const makeUuid = deps.uuid ?? randomUuid
  const sessionStore = createJsonStore(local, SESSION_KEY, StoredSessionSchema)
  const mergeStore = createJsonStore(local, MERGE_PENDING_KEY, MergePendingSchema)

  let guestId: string | null = null

  function persistGuestId(id: string): void {
    guestId = id
    try {
      local?.setItem(GUEST_ID_KEY, id)
    } catch {}
  }

  function readStoredGuestId(): string | null {
    try {
      const stored = local?.getItem(GUEST_ID_KEY) ?? null
      return stored !== null && GuestIdSchema.safeParse(stored).success ? stored : null
    } catch {
      return null
    }
  }

  return {
    readSession: () => sessionStore.read(),
    writeSession: (value) => {
      sessionStore.write(value)
    },
    clearSession: () => {
      sessionStore.clear()
    },
    getGuestId() {
      if (guestId !== null) return guestId
      const stored = readStoredGuestId()
      if (stored !== null) {
        guestId = stored
        return stored
      }
      const created = makeUuid()
      persistGuestId(created)
      return created
    },
    rotateGuestId() {
      const created = makeUuid()
      persistGuestId(created)
      return created
    },
    readMergePending: () => mergeStore.read(),
    setMergePending: (userId) => {
      mergeStore.write({ userId })
    },
    clearMergePending: () => {
      mergeStore.clear()
    },
    clearCheckoutDraft: (userId) => {
      tryRemove(session, checkoutDraftKey(userId))
    },
    clearIntent: () => {
      tryRemove(session, INTENT_KEY)
    },
  }
}
