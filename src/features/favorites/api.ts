import { FavoritesSchema, type Favorites } from '@/contracts'
import { request } from '@/lib/http/client'

/** FAV-1..FAV-3 (docs/contracts.md §4.3). PUT e DELETE são idempotentes e devolvem a lista inteira. */

export function fetchFavorites(signal?: AbortSignal): Promise<Favorites> {
  return request(FavoritesSchema, { method: 'GET', url: '/me/favorites', signal })
}

export function addFavorite(nftId: string): Promise<Favorites> {
  return request(FavoritesSchema, {
    method: 'PUT',
    url: `/me/favorites/${encodeURIComponent(nftId)}`,
  })
}

export function removeFavorite(nftId: string): Promise<Favorites> {
  return request(FavoritesSchema, {
    method: 'DELETE',
    url: `/me/favorites/${encodeURIComponent(nftId)}`,
  })
}
