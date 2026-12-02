import { createFileRoute } from '@tanstack/react-router'
import { WalletsPage } from '@/features/wallets'

/** Carteiras principal e secundária. A guarda de sessão vem do layout `/account`. */
export const Route = createFileRoute('/account/wallets')({
  component: WalletsPage,
})
