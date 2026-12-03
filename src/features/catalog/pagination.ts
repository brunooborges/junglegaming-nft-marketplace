export type PageItem = number | 'gap'

const ALL_VISIBLE_LIMIT = 7
const EDGE_SPAN = 4

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index)
}

export function pageWindow(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 0) return []
  if (totalPages <= ALL_VISIBLE_LIMIT) return range(1, totalPages)
  if (page <= EDGE_SPAN) return [...range(1, EDGE_SPAN + 1), 'gap', totalPages]
  if (page >= totalPages - EDGE_SPAN + 1) {
    return [1, 'gap', ...range(totalPages - EDGE_SPAN, totalPages)]
  }
  return [1, 'gap', page - 1, page, page + 1, 'gap', totalPages]
}
