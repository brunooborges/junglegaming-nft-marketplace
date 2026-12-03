import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/features/auth'
import { CheckoutPage } from '@/features/checkout'

export const Route = createFileRoute('/checkout')({
  staticData: { requiresAuth: true },
  beforeLoad: requireAuth,
  component: CheckoutPage,
})
