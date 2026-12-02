import * as z from 'zod'
import { IdSchema } from './common'

/** Favoritos (docs/contracts.md §3 "Conta" e §4.3). Mais recente primeiro. */
export const FavoritesSchema = z.object({ nftIds: z.array(IdSchema) })
export type Favorites = z.infer<typeof FavoritesSchema>
