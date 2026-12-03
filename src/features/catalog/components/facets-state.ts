import type { CatalogFacets } from '@/contracts'

export type FacetsState =
  | { status: 'pending' }
  | { status: 'error'; retry: () => void }
  | { status: 'success'; data: CatalogFacets }
