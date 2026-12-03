import type { NftDetail } from '@/contracts'
import { NETWORK_LABELS } from '../format'
import { SECTION_HEADING, SECTION_HEADING_ACTIVE } from './section-heading'

interface DetailsSectionProps {
  nft: NftDetail
}

export function DetailsSection({ nft }: DetailsSectionProps) {
  const rows: readonly (readonly [string, string])[] = [
    ['Criador', `${nft.creator.name} (${nft.creator.handle})`],
    ['Coleção', nft.collection.name],
    ['Rede', NETWORK_LABELS[nft.chain]],
    ['ID do token', `#${nft.tokenId}`],
    ['Contrato', nft.contractAddress],
  ]
  return (
    <section
      aria-labelledby="detalhes-titulo"
      className="mt-12 flex flex-col gap-4 lg:mt-[88px] lg:gap-[13px]"
    >
      <h2 id="detalhes-titulo" className={SECTION_HEADING}>
        <span className={SECTION_HEADING_ACTIVE}>Detalhes do NFT</span>
      </h2>
      <dl className="grid gap-x-6 gap-y-3 text-body sm:grid-cols-[max-content_1fr]">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="font-bold">{term}:</dt>
            <dd className="break-all text-text-secondary">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
