import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Favorites } from '@/contracts'
import { useSessionManager } from '@/features/auth'
import { notifyError } from '@/lib/notify'
import { qk } from '@/lib/query-keys'
import { addFavorite, removeFavorite } from './api'

/**
 * Favoritar / desfavoritar com atualização otimista (ARCHITECTURE.md §7, "Mutations"):
 * `cancelQueries` → snapshot → patch; sucesso grava a lista do servidor; falha devolve o snapshot,
 * avisa (toast de erro, com "Tentar novamente") e `onSettled` invalida para convergir com o servidor.
 *
 * S7-o: toda continuação compara o usuário da sessão com o que iniciou a mutation antes de tocar o
 * cache ou avisar. Uma resposta tardia de quem já saiu (logout, expiração, troca) não recria o
 * cache `['user', U]` que o gerenciador acabou de remover nem fala de outro usuário.
 */

export interface FavoriteVariables {
  userId: string
  nftId: string
  /** `true` = favoritar, `false` = remover. */
  makeFavorite: boolean
}

interface FavoriteContext {
  previous: Favorites | undefined
}

/** Lista com o NFT no topo (mais recente primeiro, como o servidor) ou sem ele. */
export function patchFavorites(
  current: Favorites,
  nftId: string,
  makeFavorite: boolean,
): Favorites {
  const others = current.nftIds.filter((id) => id !== nftId)
  return { nftIds: makeFavorite ? [nftId, ...others] : others }
}

const SUCCESS_MESSAGE = {
  add: 'Adicionado aos favoritos.',
  remove: 'Removido dos favoritos.',
} as const
const FAILURE_MESSAGE = {
  add: 'Não foi possível adicionar aos favoritos. Tente novamente.',
  remove: 'Não foi possível remover dos favoritos. Tente novamente.',
} as const

export function useFavoriteMutation() {
  const queryClient = useQueryClient()
  const session = useSessionManager()
  const isCurrentUser = (userId: string): boolean => session.getState().identity?.userId === userId

  const mutation = useMutation<Favorites, Error, FavoriteVariables, FavoriteContext>({
    mutationFn: ({ nftId, makeFavorite }) =>
      makeFavorite ? addFavorite(nftId) : removeFavorite(nftId),

    onMutate: async ({ userId, nftId, makeFavorite }) => {
      const key = qk.favorites(userId)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<Favorites>(key)
      // Sem lista carregada não há o que remendar: o sucesso grava a do servidor.
      if (previous !== undefined && isCurrentUser(userId)) {
        queryClient.setQueryData(key, patchFavorites(previous, nftId, makeFavorite))
      }
      return { previous }
    },

    onSuccess: (data, { userId, makeFavorite }) => {
      if (!isCurrentUser(userId)) return
      queryClient.setQueryData(qk.favorites(userId), data)
      toast.success(SUCCESS_MESSAGE[makeFavorite ? 'add' : 'remove'])
    },

    onError: (_error, variables, context) => {
      const { userId, makeFavorite } = variables
      if (!isCurrentUser(userId)) return
      if (context?.previous !== undefined) {
        queryClient.setQueryData(qk.favorites(userId), context.previous)
      }
      notifyError(FAILURE_MESSAGE[makeFavorite ? 'add' : 'remove'], {
        action: {
          label: 'Tentar novamente',
          onClick: () => {
            if (isCurrentUser(userId)) mutation.mutate(variables)
          },
        },
      })
    },

    onSettled: (_data, _error, { userId }) => {
      if (!isCurrentUser(userId)) return
      void queryClient.invalidateQueries({ queryKey: qk.favorites(userId) })
    },
  })

  return mutation
}
