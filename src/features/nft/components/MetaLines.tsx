import type { NftDetail } from '@/contracts'

/** Metadados do Figma: ID do token, coleção e atributos (valores com o nome do traço). */
export function MetaLines({ nft, className }: { nft: NftDetail; className?: string }) {
  const attributes = nft.attributes.map((attribute) => `${attribute.trait}: ${attribute.value}`)
  return (
    <ul className={className}>
      <li>ID do token: #{nft.tokenId}</li>
      <li>Coleção: {nft.collection.name}</li>
      {attributes.length > 0 ? <li>Atributos: {attributes.join(' · ')}</li> : null}
    </ul>
  )
}
