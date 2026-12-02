import type {
  Highlights,
  NftDetail,
  NftListPage,
  NftSummary,
  NftUpdatedEvent,
  RelatedNfts,
} from '@/contracts'

/**
 * Patches puros de `nft.updated` sobre as cópias do NFT no Query cache (ARCHITECTURE.md §7, "Efeitos
 * de eventos"). O evento é um snapshot dos campos mutáveis: aplicar = substituir. Cada cópia confere
 * a PRÓPRIA versão (um item de lista antigo ainda recebe o patch, mesmo que o detalhe já esteja
 * adiante). Sem mudança, devolvem a MESMA referência (quem chama usa isso para não gravar no cache).
 */

type Mutable = Pick<NftSummary, 'id' | 'version' | 'price' | 'status' | 'totalAvailable'>

function appliesTo(item: Pick<NftSummary, 'id' | 'version'>, event: NftUpdatedEvent): boolean {
  return item.id === event.resource.id && item.version < event.version
}

/** Campos do resumo que o evento substitui; funciona para `NftSummary` e para `NftDetail`. */
export function patchSummary<T extends Mutable>(item: T, event: NftUpdatedEvent): T {
  if (!appliesTo(item, event)) return item
  const { price, status, totalAvailable } = event.payload
  return { ...item, price, status, totalAvailable, version: event.version }
}

export function patchDetail(detail: NftDetail, event: NftUpdatedEvent): NftDetail {
  if (!appliesTo(detail, event)) return detail
  const byId = new Map(event.payload.editions.map((edition) => [edition.id, edition]))
  const editions = detail.editions.map((edition) => {
    const next = byId.get(edition.id)
    if (next === undefined) return edition
    return {
      ...edition,
      price: next.price,
      available: next.available,
      status: next.status,
      unavailableReason: next.unavailableReason,
    }
  })
  return { ...patchSummary(detail, event), editions }
}

function patchItems(
  items: readonly NftSummary[],
  event: NftUpdatedEvent,
): readonly NftSummary[] | null {
  const next = items.map((item) => patchSummary(item, event))
  return next.some((item, index) => item !== items[index]) ? next : null
}

export function patchPage(page: NftListPage, event: NftUpdatedEvent): NftListPage {
  const items = patchItems(page.items, event)
  return items === null ? page : { ...page, items: [...items] }
}

export function patchRelated(related: RelatedNfts, event: NftUpdatedEvent): RelatedNfts {
  const items = patchItems(related.items, event)
  return items === null ? related : { items: [...items] }
}

export function patchHighlights(highlights: Highlights, event: NftUpdatedEvent): Highlights {
  const featured = highlights.featured === null ? null : patchSummary(highlights.featured, event)
  const items = patchItems(highlights.items, event)
  if (featured === highlights.featured && items === null) return highlights
  return { featured, items: items === null ? highlights.items : [...items] }
}
