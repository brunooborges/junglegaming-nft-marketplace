import { createFileRoute, redirect } from '@tanstack/react-router'

/** `/account` não é uma tela: leva ao perfil. */
export const Route = createFileRoute('/account/')({
  beforeLoad: () => {
    redirect({ to: '/account/profile', replace: true, throw: true })
  },
})
