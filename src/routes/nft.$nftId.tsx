import { createFileRoute } from '@tanstack/react-router'
import { NftDetailPage, prefetchNft } from '@/features/nft'

/**
 * Detalhe do NFT. O loader só aquece o cache (detalhe e relacionados), sem aguardar nem lançar: a
 * página mostra o próprio skeleton e trata o 404 (um loader aguardado mostraria o pendente genérico).
 * Rota pública: favoritar como visitante leva ao login com `redirect` de volta a esta página (D2).
 */
export const Route = createFileRoute('/nft/$nftId')({
  loader: ({ context, params }) => {
    prefetchNft(context.queryClient, params.nftId)
  },
  component: NftDetailRoute,
})

function NftDetailRoute() {
  const { nftId } = Route.useParams()
  return <NftDetailPage nftId={nftId} />
}
