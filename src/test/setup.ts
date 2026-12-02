import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  // O Sonner guarda os toasts num estado global e um `Toaster` novo reexibe os ativos: sem isto o aviso
  // de um teste aparece no seguinte.
  toast.dismiss()
})

// Testes com `@vitest-environment node` não têm DOM: os stubs abaixo valem só no jsdom.
if (typeof window !== 'undefined') {
  // jsdom não implementa estas APIs; componentes de UI (Radix, etc.) dependem delas.
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })

  // O Sonner captura o ponteiro ao apertar um toast (gesto de arrastar); jsdom não tem a API.
  Element.prototype.setPointerCapture = () => undefined

  // jsdom loga "Not implemented: window.scrollTo" a cada navegação do roteador.
  window.scrollTo = vi.fn()

  class ResizeObserverStub {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
}
