import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth'
import { walletsQueryOptions } from '../queries'
import { useWalletActions } from '../use-wallet-actions'
import { WalletSection } from './WalletSection'

/**
 * Carteiras (`/account/wallets`, rota privada): a principal e a secundária (F2). O `key` por usuário
 * garante que um login diferente nunca reaproveita o estado dos formulários anteriores.
 */
export function WalletsPage() {
  const { identity } = useAuth()
  if (identity === null) return null
  return <WalletsView key={identity.userId} userId={identity.userId} />
}

function WalletsView({ userId }: { userId: string }) {
  const query = useQuery(walletsQueryOptions(userId))
  const actions = useWalletActions(userId)
  const items = query.data?.items

  return (
    <div className="flex flex-col gap-[30px]">
      <title>Carteiras · Kurio</title>
      <h1 className="sr-only">Carteiras</h1>
      {items !== undefined ? (
        <>
          <WalletSection
            walletRole="primary"
            wallet={items.find((wallet) => wallet.role === 'primary')}
            primaryExists={items.some((wallet) => wallet.role === 'primary')}
            actions={actions}
          />
          <WalletSection
            walletRole="secondary"
            wallet={items.find((wallet) => wallet.role === 'secondary')}
            primaryExists={items.some((wallet) => wallet.role === 'primary')}
            actions={actions}
          />
        </>
      ) : query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 text-body">
          <p>Não foi possível carregar suas carteiras.</p>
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
        <div aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only" role="status">
            Carregando carteiras…
          </span>
          <Skeleton className="h-6 w-48 rounded-[3px]" />
          <Skeleton className="h-[300px] rounded-[3px]" />
        </div>
      )}
    </div>
  )
}
