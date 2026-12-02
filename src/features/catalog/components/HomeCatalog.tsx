import { useEffect, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import type { NftListPage } from '@/contracts'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { facetsQueryOptions, highlightsQueryOptions, useCatalogList } from '../queries'
import { applyPatch, hasActiveFilters, type CatalogSearch } from '../search'
import { CatalogGrid, CatalogSkeleton } from './CatalogGrid'
import { CatalogEmpty, CatalogError } from './CatalogStates'
import { CatalogToolbar } from './CatalogToolbar'
import type { FacetsState } from './facets-state'
import { FeaturedBanner } from './FeaturedBanner'
import { FiltersPanel } from './FiltersPanel'
import { FiltersSheet } from './FiltersSheet'
import { Pagination } from './Pagination'
import { SearchField } from './SearchField'

/** Como a rota (ou o teste) recebe uma nova busca: `replace` troca a entrada do histórico (digitação). */
export type SearchChangeHandler = (next: CatalogSearch, options?: { replace?: boolean }) => void

interface HomeCatalogProps {
  search: CatalogSearch
  /** Ausente = inerte (a página no plano de fundo do diálogo de login: nada navega). */
  onSearchChange?: SearchChangeHandler
  /** Conteúdo entre a busca e o catálogo (o banner do mobile). */
  intro?: ReactNode
}

function resultCountText(page: NftListPage | undefined): string {
  if (page === undefined) return ''
  return `${String(page.total)} ${page.total === 1 ? 'NFT encontrado' : 'NFTs encontrados'}`
}

/** Página pedida além da última (URL à mão, filtro que encolheu o resultado): volta para a última. */
function useClampPage(
  search: CatalogSearch,
  page: NftListPage | undefined,
  isCurrent: boolean,
  change: SearchChangeHandler,
) {
  const totalPages = page?.totalPages ?? 0
  const requested = search.page ?? 1
  useEffect(() => {
    if (!isCurrent || totalPages === 0 || requested <= totalPages) return
    change(applyPatch(search, { page: totalPages }), { replace: true })
  }, [isCurrent, totalPages, requested, search, change])
}

/**
 * Busca, filtros, abas, ordenação, grade e paginação. Tudo vem de `search` (a URL) e volta por
 * `onSearchChange`: o componente não guarda estado de catálogo. A lista usa `keepPreviousData`:
 * trocar a consulta mantém a grade anterior, mais clara, com o indicador de atualização.
 */
export function HomeCatalog({ search, onSearchChange, intro }: HomeCatalogProps) {
  const list = useCatalogList(search)
  const facetsQuery = useQuery(facetsQueryOptions())
  const highlights = useQuery(highlightsQueryOptions())

  const change: SearchChangeHandler = (next, options) => {
    onSearchChange?.(next, options)
  }
  const facets: FacetsState = facetsQuery.data
    ? { status: 'success', data: facetsQuery.data }
    : facetsQuery.isError
      ? {
          status: 'error',
          retry: () => {
            void facetsQuery.refetch()
          },
        }
      : { status: 'pending' }

  const page = list.data
  const isRefreshing = list.isFetching && !list.isPending
  useClampPage(search, page, !list.isPlaceholderData, change)

  const commitQuery = (text: string) => {
    if (text === (search.q ?? '')) return
    change(applyPatch(search, { q: text === '' ? undefined : text }), { replace: true })
  }
  const clear = hasActiveFilters(search)
    ? () => {
        change(
          applyPatch(search, {
            q: undefined,
            collections: [],
            chains: [],
            priceMin: undefined,
            priceMax: undefined,
          }),
        )
      }
    : undefined
  const featured = highlights.data?.featured ?? null

  return (
    <section
      aria-label="Catálogo"
      className="container-page flex flex-col gap-4 py-6 max-md:px-6 max-md:pt-10 md:gap-6 md:py-10 lg:pt-6 lg:pb-10"
    >
      <SearchField
        urlQuery={search.q}
        onCommit={commitQuery}
        action={
          <FiltersSheet
            search={search}
            facets={facets}
            onChange={(next) => {
              change(next)
            }}
          />
        }
      />
      {intro}
      <div className="grid gap-12 lg:grid-cols-[310px_1fr]">
        <aside aria-label="Filtros" className="hidden flex-col gap-6 lg:flex">
          <FiltersPanel
            hideBoxes
            search={search}
            facets={facets}
            onChange={(next) => {
              change(next)
            }}
          />
          {featured ? <FeaturedBanner nft={featured} /> : null}
          {highlights.isPending ? <Skeleton className="h-[470px] w-full" /> : null}
        </aside>
        <div className="flex min-w-0 flex-col gap-8 max-md:gap-4 lg:gap-[27px]">
          <CatalogToolbar
            search={search}
            onChange={(next) => {
              change(next)
            }}
          />
          <p role="status" className="sr-only">
            {isRefreshing ? '' : resultCountText(page)}
          </p>
          {isRefreshing ? (
            <p
              role="status"
              aria-label="Atualizando resultados"
              className="-mt-4 flex items-center gap-2 text-caption text-text-secondary"
            >
              <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-primary" />
              Atualizando resultados…
            </p>
          ) : null}
          <div id={CATALOG_ANCHOR_ID} tabIndex={-1} className="scroll-mt-4 outline-none">
            {list.isPending ? <CatalogSkeleton /> : null}
            {list.isError ? (
              <CatalogError
                isRetrying={list.isFetching}
                onRetry={() => {
                  void list.refetch()
                }}
              />
            ) : null}
            {page?.total === 0 ? <CatalogEmpty onClear={clear} /> : null}
            {page && page.total > 0 && page.items.length === 0 ? <CatalogSkeleton /> : null}
            {page && page.items.length > 0 ? (
              <CatalogGrid items={page.items} isBusy={list.isPlaceholderData || isRefreshing} />
            ) : null}
          </div>
          {page && page.items.length > 0 ? (
            <Pagination search={search} page={search.page ?? 1} totalPages={page.totalPages} />
          ) : null}
        </div>
      </div>
    </section>
  )
}
