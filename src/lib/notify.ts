import { toast, type ExternalToast } from 'sonner'

/** Errors stay on screen longer than the 4 s default: they need to be read and acted on. */
export const ERROR_TOAST_DURATION_MS = 8000

/** Error toast with the app-wide duration; the caller may still override it per toast. */
export function notifyError(message: string, options: ExternalToast = {}) {
  return toast.error(message, { duration: ERROR_TOAST_DURATION_MS, ...options })
}
