import { checkoutDraftKey } from '@/features/auth'
import { safeStorage } from '@/lib/storage'

export function clearCheckoutDraft(userId: string): void {
  try {
    safeStorage('session')?.removeItem(checkoutDraftKey(userId))
  } catch {}
}
