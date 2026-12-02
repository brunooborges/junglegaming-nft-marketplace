import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { vi } from 'vitest'
import { renderWithRouter } from '@/test/render-with-router'
import type { CatalogSearch } from '../search'
import { HomeCatalog, type SearchChangeHandler } from './HomeCatalog'

/** Sem retry: os testes de erro não esperam o backoff (o padrão do app é coberto em query-client.test). */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

interface HarnessProps {
  initial: CatalogSearch
  onChange: SearchChangeHandler
  controlled: boolean
}

/** Faz o papel da rota: guarda a busca em estado e a devolve ao catálogo, como o `useSearch` faria. */
function Harness({ initial, onChange, controlled }: HarnessProps) {
  const [search, setSearch] = useState(initial)
  return (
    <HomeCatalog
      search={search}
      {...(controlled
        ? {
            onSearchChange: (next: CatalogSearch, options?: { replace?: boolean }) => {
              setSearch(next)
              onChange(next, options)
            },
          }
        : {})}
    />
  )
}

export interface RenderCatalogOptions {
  /** Pathname (com hash) inicial do histórico em memória. */
  path?: string
  /** Sem `onSearchChange` o catálogo fica inerte (plano de fundo do diálogo de login). */
  controlled?: boolean
  queryClient?: QueryClient
}

export async function renderCatalog(
  initial: CatalogSearch = {},
  options: RenderCatalogOptions = {},
) {
  const { path = '/', controlled = true, queryClient = createTestQueryClient() } = options
  const onSearchChange = vi.fn<SearchChangeHandler>()
  const view = await renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <Harness initial={initial} onChange={onSearchChange} controlled={controlled} />
    </QueryClientProvider>,
    { path },
  )
  return { ...view, queryClient, onSearchChange }
}
