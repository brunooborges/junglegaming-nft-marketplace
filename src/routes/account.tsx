import { createFileRoute, Outlet } from '@tanstack/react-router'
import { AccountShell } from '@/components/layout/AccountShell'
import { requireAuth, useAuth } from '@/features/auth'

/**
 * Layout da conta (`/account/*`): privado (`requireAuth`); a casca traz a barra lateral "Meu perfil"
 * e a ação de sair. Perfil e carteiras são as telas filhas.
 */
export const Route = createFileRoute('/account')({
  staticData: { requiresAuth: true },
  beforeLoad: requireAuth,
  component: AccountLayout,
})

function AccountLayout() {
  const { logout } = useAuth()
  return (
    <AccountShell
      onLogout={() => {
        void logout()
      }}
    >
      <Outlet />
    </AccountShell>
  )
}
