import type { CatalogFacets } from '@/contracts'

/** Estado das facets (CAT-1) já resumido para os filtros: sem expor o objeto do TanStack Query. */
export type FacetsState =
  | { status: 'pending' }
  | { status: 'error'; retry: () => void }
  | { status: 'success'; data: CatalogFacets }
