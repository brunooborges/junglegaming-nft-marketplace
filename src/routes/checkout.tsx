import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/features/auth'
import { CheckoutPage } from '@/features/checkout'

/**
 * Pagamento: privado (`requireAuth`). Uma sessão expirada no meio do envio leva ao login e volta
 * aqui; o rascunho e a tentativa (mesma chave de idempotência) são retomados (ARCHITECTURE.md §8, §10).
 */
export const Route = createFileRoute('/checkout')({
  staticData: { requiresAuth: true },
  beforeLoad: requireAuth,
  component: CheckoutPage,
})
