import { useId, type ReactNode } from 'react'
import { cn } from 'cn'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import type { CatalogFacets } from '@/contracts'
import { applyPatch, toggleValue, type CatalogPatch, type CatalogSearch } from '../search'
import type { FacetsState } from './facets-state'
import { PriceRangeFilter } from './PriceRangeFilter'

interface FiltersPanelProps {
  search: CatalogSearch
  facets: FacetsState
  /** Aplica uma mudança de filtro (a página volta para 1). */
  onChange: (next: CatalogSearch) => void
  className?: string
  /** Barra lateral do desktop: lista de opções sem a caixa desenhada (ver `OptionList`). */
  hideBoxes?: boolean
}

interface FacetOption<T extends string> {
  id: T
  name: string
  count: number
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-body-lg/4 font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}

interface OptionListProps<T extends string> {
  label: string
  options: readonly FacetOption<T>[]
  selected: readonly T[]
  onToggle: (id: T) => void
  /** Sem recuo à direita (a lista "Rede" do Figma estende a contagem até a borda do painel). */
  flushEnd?: boolean
  /** Contagem em negrito (lista "Coleções" do Figma; a de "Rede" é regular). */
  boldCount?: boolean
  /** Barra lateral do desktop (Figma): a caixa fica só para leitores de tela e teclado. */
  hideBox: boolean
}

/**
 * Linha de checkbox: nome à esquerda, contagem global (O4) à direita. Na barra lateral do desktop,
 * como no Figma, a caixa não é desenhada (fica só para leitores de tela e teclado); a linha marcada
 * fica em `text-accent` e sublinhada, para o estado não depender só da cor. No Sheet (sem quadro
 * no Figma) a caixa segue visível.
 */
function OptionList<T extends string>({
  label,
  options,
  selected,
  onToggle,
  flushEnd = false,
  boldCount = false,
  hideBox,
}: OptionListProps<T>) {
  return (
    <ul aria-label={label} className={cn('flex flex-col pl-3', flushEnd ? 'pt-px' : 'pr-3')}>
      {options.map((option) => {
        const isSelected = selected.includes(option.id)
        return (
          <li key={option.id}>
            <label
              className={cn(
                'relative flex min-h-10 cursor-pointer items-center text-[15px] transition-colors hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                isSelected ? 'text-text-accent' : 'text-text-secondary',
              )}
            >
              <span className={hideBox ? 'sr-only' : 'mr-3 flex'}>
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => {
                    onToggle(option.id)
                  }}
                  aria-label={`${option.name} (${String(option.count)})`}
                />
              </span>
              <span
                className={cn(
                  'flex-1',
                  isSelected && 'underline decoration-primary decoration-2 underline-offset-4',
                )}
              >
                {option.name}
              </span>
              <span className={boldCount ? 'font-bold' : undefined}>({option.count})</span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function FiltersSkeleton() {
  return (
    <div role="status" aria-label="Carregando filtros" className="flex flex-col gap-3">
      {Array.from({ length: 9 }, (_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
      <Skeleton className="mt-4 h-24 w-full" />
    </div>
  )
}

function FacetsFailure({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 text-body text-text-secondary">
      <p>Não foi possível carregar os filtros.</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-sm font-bold text-text-accent underline underline-offset-4"
      >
        Tentar novamente
      </button>
    </div>
  )
}

function FacetFilters({
  facets,
  search,
  onChange,
  hideBoxes,
}: {
  facets: CatalogFacets
  search: CatalogSearch
  onChange: (next: CatalogSearch) => void
  hideBoxes: boolean
}) {
  const change = (patch: CatalogPatch) => {
    onChange(applyPatch(search, patch))
  }
  const collections = facets.collections.map(({ slug, name, count }) => ({ id: slug, name, count }))
  const chains = facets.chains.map(({ id, name, count }) => ({ id, name, count }))

  return (
    <>
      <Group title="Coleções">
        <OptionList
          hideBox={hideBoxes}
          boldCount
          label="Coleções"
          options={collections}
          selected={search.collections ?? []}
          onToggle={(slug) => {
            change({ collections: toggleValue(search.collections, slug) })
          }}
        />
      </Group>
      <Group title="Faixa de preço">
        <PriceRangeFilter
          key={`${search.priceMin ?? ''}|${search.priceMax ?? ''}`}
          range={facets.priceRange}
          applied={search}
          onApply={change}
        />
      </Group>
      <Group title="Rede">
        <OptionList
          hideBox={hideBoxes}
          flushEnd
          label="Rede"
          options={chains}
          selected={search.chains ?? []}
          onToggle={(id) => {
            change({ chains: toggleValue(search.chains, id) })
          }}
        />
      </Group>
    </>
  )
}

/** Filtros do catálogo: a mesma árvore vai na barra lateral (desktop) e no Sheet (abaixo de lg). */
export function FiltersPanel({
  search,
  facets,
  onChange,
  className,
  hideBoxes = false,
}: FiltersPanelProps) {
  return (
    <div className={cn('flex flex-col gap-10 bg-surface-card px-5 pt-5 pb-[19px]', className)}>
      {facets.status === 'pending' ? <FiltersSkeleton /> : null}
      {facets.status === 'error' ? <FacetsFailure onRetry={facets.retry} /> : null}
      {facets.status === 'success' ? (
        <FacetFilters
          facets={facets.data}
          search={search}
          onChange={onChange}
          hideBoxes={hideBoxes}
        />
      ) : null}
    </div>
  )
}
