import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import arrowSrc from '@/assets/figma/icon-arrow-right-2.svg'
import { MaskIcon } from '@/components/layout/MaskIcon'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { pageWindow } from '../pagination'
import { applyPatch, type CatalogSearch } from '../search'

interface PaginationProps {
  search: CatalogSearch
  page: number
  totalPages: number
}

const BOX = 'flex size-[35px] items-center justify-center rounded-sm text-body-lg'
const IDLE = 'border border-border text-foreground hover:bg-surface-raised'

/** Leva o topo da grade de volta à tela: a barra fica embaixo e a página nova começa no alto. */
function scrollGridIntoView(): void {
  document.getElementById(CATALOG_ANCHOR_ID)?.scrollIntoView({ block: 'start' })
}

/**
 * Paginação numerada. Cada item é um link real (abre em outra aba, entra no histórico) com a busca
 * absoluta da página; o da página atual leva a própria busca para o roteador reconhecê-lo como ativo
 * (`aria-current="page"`).
 */
export function Pagination({ search, page, totalPages }: PaginationProps) {
  if (totalPages <= 1) return null
  const target = (next: number) => (next === page ? search : applyPatch(search, { page: next }))
  const arrow = (label: string, next: number, rotation: string) => (
    <Link
      to="/"
      search={target(next)}
      resetScroll={false}
      activeOptions={{ exact: true }}
      onClick={scrollGridIntoView}
      aria-label={label}
      className={cn(BOX, IDLE)}
    >
      <MaskIcon src={arrowSrc} className={cn('h-[7px] w-3', rotation)} />
    </Link>
  )

  return (
    <nav aria-label="Paginação" className="flex flex-wrap justify-end gap-2 lg:mt-[53px]">
      {page > 1 ? arrow('Página anterior', page - 1, 'rotate-90') : null}
      {pageWindow(page, totalPages).map((item, index) =>
        item === 'gap' ? (
          <span
            key={`gap-${String(index)}`}
            aria-hidden="true"
            className={cn(BOX, 'text-text-secondary')}
          >
            …
          </span>
        ) : (
          <Link
            key={item}
            to="/"
            search={target(item)}
            resetScroll={false}
            activeOptions={{ exact: true }}
            onClick={scrollGridIntoView}
            aria-label={`Página ${String(item)}`}
            className={cn(
              BOX,
              item === page ? 'bg-primary font-bold text-primary-foreground' : IDLE,
            )}
          >
            {item}
          </Link>
        ),
      )}
      {page < totalPages ? arrow('Próxima página', page + 1, '-rotate-90') : null}
    </nav>
  )
}
