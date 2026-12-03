import * as z from 'zod'
import { IdSchema } from './common'

export const FavoritesSchema = z.object({ nftIds: z.array(IdSchema) })
export type Favorites = z.infer<typeof FavoritesSchema>
