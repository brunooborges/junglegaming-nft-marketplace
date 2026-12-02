import { useQuery } from '@tanstack/react-query'
import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { useAuth } from '@/features/auth'
import { PATHS } from '@/lib/paths'
import { sanitizeRedirect } from '@/lib/redirect'
import { saveFavoriteIntent, takeFavoriteIntent } from './intent'
import { favoritesQueryOptions } from './queries'
import { useFavoriteMutation } from './use-favorite-mutation'

export interface FavoriteControl {
  isFavorite: boolean
  /** A lista de favoritos do usuário ainda não chegou: o controle fica desabilitado. */
  isLoading: boolean
  /** Há uma mutation em andamento: novos cliques são ignorados (sem corrida entre snapshots). */
  isPending: boolean
  /** Usuário: alterna com atualização otimista. Visitante: guarda a intenção e vai ao login (D2). */
  toggle: () => void
}

/**
 * Favorito de um NFT para o usuário da sessão. O dado é do servidor (query + mutation otimista);
 * nada é guardado no cliente além do cache. Visitante nunca chama a API de favoritos.
 */
export function useFavorite(nftId: string): FavoriteControl {
  const { status, identity } = useAuth()
  const userId = status === 'authenticated' ? (identity?.userId ?? null) : null
  const navigate = useNavigate()
  const href = useRouterState({ select: (state) => state.location.href })
  const favorites = useQuery(favoritesQueryOptions(userId))
  const mutation = useFavoriteMutation()
  // Em ref: dois cliques no mesmo instante chegam antes de o React renderizar `isPending`.
  const inFlight = useRef(false)

  const isFavorite = favorites.data?.nftIds.includes(nftId) ?? false

  function toggle(): void {
    if (inFlight.current) return
    if (userId === null) {
      const redirect = sanitizeRedirect(href)
      saveFavoriteIntent({ nftId, redirect })
      void navigate({ to: PATHS.login, search: { redirect } })
      return
    }
    inFlight.current = true
    mutation.mutate(
      { userId, nftId, makeFavorite: !isFavorite },
      {
        onSettled: () => {
          inFlight.current = false
        },
      },
    )
  }

  return {
    isFavorite,
    isLoading: userId !== null && favorites.isPending,
    isPending: mutation.isPending,
    toggle,
  }
}

/**
 * Aplica o favorito pendente (D2) quando o visitante volta do login para esta página. A intenção
 * vale para uma única tentativa: ao montar com a sessão decidida ela é lida e apagada, e só é
 * aplicada se houver usuário, o NFT for este e o endereço atual for o `redirect` guardado. Qualquer
 * outra situação (login cancelado, outro fluxo, outro NFT) a descarta sem efeito.
 *
 * O endereço é lido do roteador dentro do efeito, não como dependência: ele muda justamente quando o
 * visitante clica em "Favoritar" e vai ao login, e um efeito reexecutado ali apagaria a intenção
 * recém-gravada.
 */
export function useApplyPendingFavorite(nftId: string): void {
  const { status, identity } = useAuth()
  const router = useRouter()
  const { mutate } = useFavoriteMutation()
  const userId = status === 'authenticated' ? (identity?.userId ?? null) : null

  useEffect(() => {
    if (status === 'restoring') return
    const intent = takeFavoriteIntent()
    if (intent === null || userId === null) return
    const here = sanitizeRedirect(router.state.location.href)
    if (intent.nftId !== nftId || sanitizeRedirect(intent.redirect) !== here) return
    mutate({ userId, nftId, makeFavorite: true })
  }, [status, userId, nftId, router, mutate])
}
