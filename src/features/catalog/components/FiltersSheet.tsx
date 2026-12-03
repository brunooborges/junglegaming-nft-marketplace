import { useState } from 'react'
import filterIconSrc from '@/assets/figma/mobile-icon-filter.svg'
import { MaskIcon } from '@/components/layout/MaskIcon'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import type { CatalogSearch } from '../search'
import type { FacetsState } from './facets-state'
import { FiltersPanel } from './FiltersPanel'

const DESKTOP_QUERY = '(min-width: 64rem)'

interface FiltersSheetProps {
  search: CatalogSearch
  facets: FacetsState
  onChange: (next: CatalogSearch) => void
}

export function FiltersSheet({ search, facets, onChange }: FiltersSheetProps) {
  const [isOpen, setIsOpen] = useState(false)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  if (isDesktop && isOpen) setIsOpen(false)

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          aria-label="Filtros"
          className="size-[45px] shrink-0 rounded-[14px] bg-[linear-gradient(137deg,color-mix(in_oklab,var(--primary)_45%,transparent),var(--primary))] p-0 lg:hidden"
        >
          <MaskIcon src={filterIconSrc} className="size-4 text-ink" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="gap-0 overflow-y-auto bg-ink">
        <SheetHeader>
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription className="sr-only">
            Refine o catálogo por coleção, faixa de preço e rede.
          </SheetDescription>
        </SheetHeader>
        <FiltersPanel search={search} facets={facets} onChange={onChange} />
      </SheetContent>
    </Sheet>
  )
}
