import { useQuery } from '@tanstack/react-query'
import { NotFound } from '@/components/feedback/NotFound'
import { Button } from '@/components/ui/button'
import { FEEDBACK_SECTION, FEEDBACK_TEXT } from '@/components/feedback/feedback-styles'
import type { NftDetail } from '@/contracts'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { isApiError } from '@/lib/http/api-error'
import { nftDetailQueryOptions } from '../queries'
import { useDetailState } from '../use-detail-state'
import { DetailDesktop } from './DetailDesktop'
import { DetailMobile } from './DetailMobile'
import { DetailSkeleton } from './DetailSkeleton'

/** A partir de `md` (768 px) vale o layout desktop; abaixo, o do Figma mobile. */
const DESKTOP_QUERY = '(min-width: 48rem)'

interface NftDetailPageProps {
  nftId: string
}

function useDetailLayout(): 'desktop' | 'mobile' {
  return useMediaQuery(DESKTOP_QUERY) ? 'desktop' : 'mobile'
}

function LoadedDetail({ nft }: { nft: NftDetail }) {
  const layout = useDetailLayout()
  const state = useDetailState(nft)
  return (
    <>
      <title>{`${nft.name} · Kurio`}</title>
      {layout === 'desktop' ? (
        <DetailDesktop nft={nft} state={state} />
      ) : (
        <DetailMobile nft={nft} state={state} />
      )}
    </>
  )
}

/**
 * Detalhe do NFT (`/nft/$nftId`): skeleton na primeira carga, a página de "não encontrado" para um
 * id desconhecido (404 do CAT-4, sem retry) e erro com "Tentar novamente" para as demais falhas.
 */
export function NftDetailPage({ nftId }: NftDetailPageProps) {
  const layout = useDetailLayout()
  const query = useQuery(nftDetailQueryOptions(nftId))

  if (query.isPending) return <DetailSkeleton layout={layout} />

  if (query.isError) {
    if (isApiError(query.error) && query.error.status === 404) return <NotFound />
    return (
      <section role="alert" className={FEEDBACK_SECTION}>
        <p className={FEEDBACK_TEXT}>Não foi possível carregar este NFT. Tente novamente.</p>
        <Button
          type="button"
          onClick={() => {
            void query.refetch()
          }}
        >
          Tentar novamente
        </Button>
      </section>
    )
  }

  return <LoadedDetail nft={query.data} />
}
