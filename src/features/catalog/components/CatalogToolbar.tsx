import { useId } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CATALOG_SORTS, CATALOG_TABS } from '@/contracts'
import { applyPatch, type CatalogSearch } from '../search'

type Tab = (typeof CATALOG_TABS)[number]
type Sort = (typeof CATALOG_SORTS)[number]

const TAB_LABELS: Record<Tab, string> = {
  all: 'Todos os NFTs',
  new: 'Novos lançamentos',
  trending: 'Em alta',
}

const SORT_LABELS: Record<Sort, string> = {
  recent: 'Listados recentemente',
  price_asc: 'Menor preço',
  price_desc: 'Maior preço',
  popular: 'Mais populares',
}

function isSort(value: string): value is Sort {
  return CATALOG_SORTS.includes(value as Sort)
}

interface CatalogToolbarProps {
  search: CatalogSearch
  onChange: (next: CatalogSearch) => void
}

/**
 * Abas e ordenação. As abas são links reais (`<nav>` com `aria-current`, não um tablist: trocam a
 * URL, não painéis). A aba ativa leva a própria busca, para o roteador marcá-la como ativa; as
 * outras levam a busca com a aba trocada e a página zerada.
 */
export function CatalogToolbar({ search, onChange }: CatalogToolbarProps) {
  const sortLabelId = useId()
  const currentTab = search.tab ?? 'all'
  const currentSort = search.sort ?? 'recent'

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <nav aria-label="Seções do catálogo" className="flex flex-wrap gap-x-4 gap-y-2 md:gap-x-5">
        {CATALOG_TABS.map((tab) => (
          <Link
            key={tab}
            to="/"
            search={tab === currentTab ? search : applyPatch(search, { tab })}
            resetScroll={false}
            activeOptions={{ exact: true }}
            className={cn(
              // Figma: texto de 20 px, sublinhado de 2 px a 1 px do texto e com ~86 % da largura.
              'relative -mt-px pb-[3px] text-sm/[18px] font-medium transition-colors md:mt-0 md:pb-[5px] md:text-[15px]/[18px]',
              tab === currentTab
                ? "text-text-accent after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:bg-primary after:content-[''] lg:after:w-[86%]"
                : 'text-foreground hover:text-text-accent',
            )}
          >
            {TAB_LABELS[tab]}
          </Link>
        ))}
      </nav>
      <div className="flex shrink-0 items-center gap-1 text-[15px]/5 whitespace-nowrap">
        <span id={sortLabelId} className="text-text-secondary">
          Ordenar por:
        </span>
        <Select
          value={currentSort}
          onValueChange={(value) => {
            if (isSort(value)) onChange(applyPatch(search, { sort: value }))
          }}
        >
          <SelectTrigger
            aria-labelledby={sortLabelId}
            className="h-auto border-0 bg-transparent px-2 py-1 text-[15px]/5 lg:px-0 lg:py-0 lg:data-[size=default]:h-5"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {CATALOG_SORTS.map((sort) => (
              <SelectItem key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
