import { useEffect, useRef, useState } from 'react'
import { emptyDraft, type CheckoutDraft, type DraftStore } from './draft'

type DraftPatch = Partial<CheckoutDraft> | ((previous: CheckoutDraft) => Partial<CheckoutDraft>)

export interface DraftState {
  draft: CheckoutDraft | null

  persist: (patch: DraftPatch) => void

  reset: () => void
}

export function useCheckoutDraft(store: DraftStore, prefill: CheckoutDraft | null): DraftState {
  const [draft, setDraft] = useState<CheckoutDraft | null>(() => store.read())

  const latest = useRef(draft)
  useEffect(() => {
    latest.current = draft
  }, [draft])

  if (draft === null && prefill !== null) setDraft(prefill)

  function persist(patch: DraftPatch): void {
    const base = latest.current ?? prefill ?? emptyDraft()
    const next = { ...base, ...(typeof patch === 'function' ? patch(base) : patch) }
    latest.current = next
    store.write(next)
    setDraft(next)
  }

  function reset(): void {
    store.clear()
    latest.current = null
    setDraft(prefill)
  }

  return { draft, persist, reset }
}
