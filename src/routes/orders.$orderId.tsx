import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/features/auth'
import { OrderPage } from '@/features/orders'

/**
 * Status e recibo do pedido. Privada (`requireAuth`); o servidor só entrega o pedido ao dono (403
 * para outro usuário, sem dados). Recibo só para `confirmed`.
 */
export const Route = createFileRoute('/orders/$orderId')({
  staticData: { requiresAuth: true },
  beforeLoad: requireAuth,
  component: OrderRoute,
})

function OrderRoute() {
  const { orderId } = Route.useParams()
  return <OrderPage orderId={orderId} />
}
