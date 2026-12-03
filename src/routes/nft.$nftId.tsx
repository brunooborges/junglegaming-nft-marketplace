import { createFileRoute } from '@tanstack/react-router'
import { NftDetailPage, prefetchNft } from '@/features/nft'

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
