import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/features/auth'
import { OrderPage } from '@/features/orders'

export const Route = createFileRoute('/orders/$orderId')({
  staticData: { requiresAuth: true },
  beforeLoad: requireAuth,
  component: OrderRoute,
})

function OrderRoute() {
  const { orderId } = Route.useParams()
  return <OrderPage orderId={orderId} />
}
