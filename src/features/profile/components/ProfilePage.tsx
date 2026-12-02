import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth'
import { profileQueryOptions } from '../queries'
import { useProfileActions } from '../use-profile-actions'
import { ProfileForm } from './ProfileForm'

/**
 * Perfil do colecionador (`/account/profile`, rota privada). O `key` por usuário garante que um login
 * diferente nunca reaproveita o estado do formulário anterior.
 */
export function ProfilePage() {
  const { identity } = useAuth()
  if (identity === null) return null
  return <ProfileView key={identity.userId} userId={identity.userId} />
}

function ProfileView({ userId }: { userId: string }) {
  const query = useQuery(profileQueryOptions(userId))
  const actions = useProfileActions(userId)

  return (
    <section aria-labelledby="perfil-titulo" className="flex flex-col gap-[34px]">
      <title>Perfil do colecionador · Kurio</title>
      <h1 id="perfil-titulo" className="h-[18px] text-[16px]/[18px] font-bold">
        Perfil do colecionador
      </h1>
      {query.data !== undefined ? (
        <ProfileForm profile={query.data} actions={actions} />
      ) : query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 text-body">
          <p>Não foi possível carregar seu perfil.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void query.refetch()
            }}
          >
            Tentar novamente
          </Button>
        </div>
      ) : (
        <ProfileSkeleton />
      )}
    </section>
  )
}

function ProfileSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-x-7 gap-y-7 md:grid-cols-2">
      <span className="sr-only" role="status">
        Carregando perfil…
      </span>
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-[75px] rounded-[3px]" />
      ))}
    </div>
  )
}
