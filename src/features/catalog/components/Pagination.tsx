import arrowSrc from '@/assets/figma/icon-arrow-right-2.svg'
import { MaskIcon } from '@/components/layout/MaskIcon'
import { cn } from '@/lib/utils'
import { Link } from '@tanstack/react-router'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { pageWindow } from '../pagination'
import { applyPatch, type CatalogSearch } from '../search'

interface PaginationProps {
  search: CatalogSearch
  page: number
  totalPages: number
}

const BOX = 'flex min-w-[35px] min-h-[35px] items-center justify-center rounded-sm text-body-lg'
const IDLE = 'border border-border text-foreground hover:bg-surface-raised'

function scrollGridIntoView(): void {
  document.getElementById(CATALOG_ANCHOR_ID)?.scrollIntoView({ block: 'start' })
}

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
    <nav
      aria-label="Paginação"
      className="flex max-h-[35px] max-w-[207px] justify-end gap-2 self-end lg:mt-[88px]"
    >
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
