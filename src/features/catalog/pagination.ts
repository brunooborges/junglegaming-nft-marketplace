/** Itens da paginação numerada: números de página e `'gap'` (reticências). */
export type PageItem = number | 'gap'

const ALL_VISIBLE_LIMIT = 7
const EDGE_SPAN = 4

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index)
}

/**
 * Janela de páginas: com até 7 páginas mostra todas; acima disso, sempre 7 itens (primeira, última,
 * a atual com vizinhas e até duas reticências), então a barra não muda de largura ao navegar.
 */
export function pageWindow(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 0) return []
  if (totalPages <= ALL_VISIBLE_LIMIT) return range(1, totalPages)
  if (page <= EDGE_SPAN) return [...range(1, EDGE_SPAN + 1), 'gap', totalPages]
  if (page >= totalPages - EDGE_SPAN + 1) {
    return [1, 'gap', ...range(totalPages - EDGE_SPAN, totalPages)]
  }
  return [1, 'gap', page - 1, page, page + 1, 'gap', totalPages]
}
