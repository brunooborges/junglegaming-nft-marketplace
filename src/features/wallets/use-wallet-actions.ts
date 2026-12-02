import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { CreateWalletRequest, UpdateWalletRequest, WalletList } from '@/contracts'
import { useSessionManager } from '@/features/auth'
import { qk } from '@/lib/query-keys'
import { createWallet, updateWallet } from './api'
import { errorsFromWalletApi, type WalletApiErrors } from './form'

/**
 * Mutations de carteira (ARCHITECTURE.md §7): pessimistas, a lista devolvida pelo servidor vira o
 * cache `qk.wallets(U)` (o checkout lê o mesmo cache). S7-o: depois de um logout ou troca de usuário
 * a resposta tardia não grava no cache nem avisa.
 */

export type WalletActionResult =
  { ok: true; wallets: WalletList } | { ok: false; errors: WalletApiErrors }

export interface WalletActions {
  create: (body: CreateWalletRequest, message: string) => Promise<WalletActionResult>
  update: (
    walletId: string,
    body: UpdateWalletRequest,
    message: string,
  ) => Promise<WalletActionResult>
  isPending: boolean
}

export function useWalletActions(userId: string): WalletActions {
  const queryClient = useQueryClient()
  const session = useSessionManager()
  const isCurrentUser = (): boolean => session.getState().identity?.userId === userId

  async function run(
    action: () => Promise<WalletList>,
    message: string,
  ): Promise<WalletActionResult> {
    try {
      const wallets = await action()
      if (isCurrentUser()) {
        queryClient.setQueryData(qk.wallets(userId), wallets)
        toast.success(message)
      }
      return { ok: true, wallets }
    } catch (error: unknown) {
      return { ok: false, errors: errorsFromWalletApi(error) }
    }
  }

  const creation = useMutation({ mutationFn: createWallet })
  const change = useMutation({
    mutationFn: ({ walletId, body }: { walletId: string; body: UpdateWalletRequest }) =>
      updateWallet(walletId, body),
  })

  return {
    create: (body, message) => run(() => creation.mutateAsync(body), message),
    update: (walletId, body, message) => run(() => change.mutateAsync({ walletId, body }), message),
    isPending: creation.isPending || change.isPending,
  }
}
