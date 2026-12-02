import { afterEach, describe, expect, it } from 'vitest'
import { toast } from 'sonner'
import { ERROR_TOAST_DURATION_MS, notifyError } from './notify'

function findToast(message: string) {
  return toast.getToasts().find((item) => 'title' in item && item.title === message)
}

afterEach(() => {
  toast.dismiss()
})

describe('notifyError', () => {
  it('keeps error toasts on screen longer than the default', () => {
    notifyError('Falha ao salvar')

    const shown = findToast('Falha ao salvar')
    expect(shown).toBeDefined()
    expect(shown && 'duration' in shown ? shown.duration : undefined).toBe(ERROR_TOAST_DURATION_MS)
    expect(ERROR_TOAST_DURATION_MS).toBeGreaterThanOrEqual(8000)
  })

  it('lets the caller override the duration', () => {
    notifyError('Falha ao salvar', { duration: 1000 })

    const shown = findToast('Falha ao salvar')
    expect(shown && 'duration' in shown ? shown.duration : undefined).toBe(1000)
  })
})
