import { createFileRoute } from '@tanstack/react-router'
import { HomePage } from '@/features/catalog'

export const Route = createFileRoute('/')({
  component: HomePage,
})
