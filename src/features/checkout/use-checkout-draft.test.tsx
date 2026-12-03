import { act, renderHook } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { StorageLike } from '@/lib/storage'
import { createDraftStore, emptyDraft, type CheckoutDraft, type DraftStore } from './draft'
import { useCheckoutDraft } from './use-checkout-draft'

function memoryStorage(): StorageLike {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

function strict({ children }: { children: ReactNode }) {
  return <StrictMode>{children}</StrictMode>
}

const prefill: CheckoutDraft = {
  ...emptyDraft(),
  walletId: 'wal_a_primary',
  form: { ...emptyDraft().form, displayName: 'Ana' },
}

function setup(store: DraftStore, initial: CheckoutDraft | null = prefill) {
  return renderHook(() => useCheckoutDraft(store, initial), { wrapper: strict })
}

describe('useCheckoutDraft', () => {
  it('starts from the prefill when nothing is stored, without writing it yet', () => {
    const store = createDraftStore('usr_a', memoryStorage())
    const write = vi.spyOn(store, 'write')

    const { result } = setup(store)

    expect(result.current.draft).toEqual(prefill)
    expect(write).not.toHaveBeenCalled()
  })

  it('prefers the stored draft over the prefill', () => {
    const store = createDraftStore('usr_a', memoryStorage())
    const stored = { ...prefill, useOther: true }
    store.write(stored)

    const { result } = setup(store)

    expect(result.current.draft).toEqual(stored)
  })

  it('waits for the prefill and adopts it once it exists', () => {
    const store = createDraftStore('usr_a', memoryStorage())
    const { result, rerender } = renderHook(
      ({ initial }: { initial: CheckoutDraft | null }) => useCheckoutDraft(store, initial),
      { wrapper: strict, initialProps: { initial: null as CheckoutDraft | null } },
    )
    expect(result.current.draft).toBeNull()

    rerender({ initial: prefill })

    expect(result.current.draft).toEqual(prefill)
  })

  it('writes the store exactly once per change, even under StrictMode', () => {
    const store = createDraftStore('usr_a', memoryStorage())
    const write = vi.spyOn(store, 'write')
    const { result } = setup(store)

    act(() => {
      result.current.persist({ useOther: true })
    })

    expect(write).toHaveBeenCalledTimes(1)
    expect(store.read()?.useOther).toBe(true)
  })

  it('applies functional patches in sequence on top of the latest draft', () => {
    const store = createDraftStore('usr_a', memoryStorage())
    const { result } = setup(store)

    act(() => {
      result.current.persist((previous) => ({
        form: { ...previous.form, username: 'ana' },
      }))
      result.current.persist((previous) => ({
        form: { ...previous.form, email: 'ana@kurio.test' },
      }))
    })

    expect(result.current.draft?.form).toMatchObject({
      displayName: 'Ana',
      username: 'ana',
      email: 'ana@kurio.test',
    })
    expect(store.read()?.form).toMatchObject({ username: 'ana', email: 'ana@kurio.test' })
  })

  it('reset clears the store and starts over from the prefill', () => {
    const store = createDraftStore('usr_a', memoryStorage())
    const { result } = setup(store)
    act(() => {
      result.current.persist({ useOther: true })
    })

    act(() => {
      result.current.reset()
    })

    expect(store.read()).toBeNull()
    expect(result.current.draft).toEqual(prefill)
  })
})
