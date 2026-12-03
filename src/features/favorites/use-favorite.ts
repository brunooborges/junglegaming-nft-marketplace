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

  isLoading: boolean

  isPending: boolean

  toggle: () => void
}

export function useFavorite(nftId: string): FavoriteControl {
  const { status, identity } = useAuth()
  const userId = status === 'authenticated' ? (identity?.userId ?? null) : null
  const navigate = useNavigate()
  const href = useRouterState({ select: (state) => state.location.href })
  const favorites = useQuery(favoritesQueryOptions(userId))
  const mutation = useFavoriteMutation()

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
