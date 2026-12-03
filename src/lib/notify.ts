import { toast, type ExternalToast } from 'sonner'

export const ERROR_TOAST_DURATION_MS = 8000

export function notifyError(message: string, options: ExternalToast = {}) {
  return toast.error(message, { duration: ERROR_TOAST_DURATION_MS, ...options })
}
