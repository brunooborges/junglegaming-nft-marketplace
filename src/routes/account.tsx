import { createFileRoute, Outlet } from '@tanstack/react-router'
import { AccountShell } from '@/components/layout/AccountShell'
import { requireAuth, useAuth } from '@/features/auth'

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
