import { NftDetailSchema, RelatedNftsSchema, type NftDetail, type RelatedNfts } from '@/contracts'
import { request } from '@/lib/http/client'

export function fetchNft(nftId: string, signal?: AbortSignal): Promise<NftDetail> {
  return request(NftDetailSchema, {
    method: 'GET',
    url: `/nfts/${encodeURIComponent(nftId)}`,
    signal,
  })
}

export function fetchRelated(nftId: string, signal?: AbortSignal): Promise<RelatedNfts> {
  return request(RelatedNftsSchema, {
    method: 'GET',
    url: `/nfts/${encodeURIComponent(nftId)}/related`,
    signal,
  })
}
