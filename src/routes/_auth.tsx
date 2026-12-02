import { createFileRoute, useRouter, useRouterState } from '@tanstack/react-router'
import { authSearchSchema, AuthSurface, closeTarget, requireGuest } from '@/features/auth'
import { HomePage } from '@/features/catalog'
import { PATHS } from '@/lib/paths'
import { sanitizeRedirect } from '@/lib/redirect'

/**
 * Layout sem caminho de `/login` e `/register`: o diálogo (desktop) ou a página (mobile) vive aqui,
 * então Entrar ↔ Criar conta troca só o conteúdo e o foco continua dentro do diálogo. Só visitante
 * entra; quem já tem sessão vai para o `redirect` (ou `/`).
 */
export const Route = createFileRoute('/_auth')({
  validateSearch: authSearchSchema,
  beforeLoad: requireGuest,
  component: AuthLayout,
})

function AuthLayout() {
  const { redirect, reason } = Route.useSearch()
  const router = useRouter()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const mode = pathname.startsWith(PATHS.register) ? 'register' : 'login'

  return (
    <>
      <title>{mode === 'login' ? 'Entrar · Kurio' : 'Criar conta · Kurio'}</title>
      <AuthSurface
        mode={mode}
        redirect={redirect}
        reason={reason}
        background={<HomePage withTitle={false} />}
        // Fechar sem entrar: um redirect privado voltaria ao guard e reabriria o diálogo.
        onClose={() => {
          router.history.replace(closeTarget(redirect))
        }}
        onSuccess={() => {
          router.history.replace(sanitizeRedirect(redirect))
        }}
      />
    </>
  )
}
