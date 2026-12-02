import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/features/auth'

/**
 * Rota privada mínima do Passo 7: prova guard, redirecionamento e retomada. É inerte de propósito:
 * não há botão de pagar nem caminho de sucesso (o checkout real é o Passo 12 e substitui este arquivo).
 */
export const Route = createFileRoute('/checkout')({
  staticData: { requiresAuth: true },
  beforeLoad: requireAuth,
  component: CheckoutPlaceholder,
})

function CheckoutPlaceholder() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      <title>Pagamento · Kurio</title>
      <h1 className="text-3xl font-semibold">Pagamento</h1>
      <p className="mt-2 text-muted-foreground">
        O pagamento ainda não está disponível nesta versão.
      </p>
    </section>
  )
}
