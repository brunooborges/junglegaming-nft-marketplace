import { createFileRoute } from '@tanstack/react-router'
import { ProfilePage } from '@/features/profile'

/** Perfil do colecionador: dados, avatar e senha. A guarda de sessão vem do layout `/account`. */
export const Route = createFileRoute('/account/profile')({
  component: ProfilePage,
})
