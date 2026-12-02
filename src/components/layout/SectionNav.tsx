import { useRouterState } from '@tanstack/react-router'
import { cn } from 'cn'
import { PATHS } from '@/lib/paths'
import underlineSrc from '@/assets/figma/nav-active-underline.svg'
import { ComingSoon } from './ComingSoon'
import { NavLink } from './NavLink'
import { getActiveNavItem, linkTo, NAV_ITEMS } from './nav'

interface SectionNavProps {
  orientation: 'horizontal' | 'vertical'
  label: string
  /** Called with the target pathname when a link is activated (the mobile menu closes the sheet). */
  onNavigate?: (targetPathname: string) => void
  className?: string
}

/** The four Figma nav items; the active one is derived from the current route. */
export function SectionNav({ orientation, label, onNavigate, className }: SectionNavProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const active = getActiveNavItem(pathname)
  const isHorizontal = orientation === 'horizontal'

  return (
    <nav aria-label={label} className={className}>
      <ul className={cn('flex', isHorizontal ? 'items-start gap-6 lg:gap-10' : 'flex-col gap-1')}>
        {NAV_ITEMS.map((item) => {
          const target = item.to
          const isActive = item.section !== null && item.section === active
          const itemClasses = cn(
            'relative flex items-center',
            // Figma: texto de 22 px no topo da linha de 24 px do cabeçalho; o sublinhado termina na base (69 px).
            isHorizontal ? 'h-[45px] items-start text-base/[22px]' : 'min-h-12 px-3 text-body-lg',
          )

          return (
            <li key={item.label} className={cn(isHorizontal && 'flex')}>
              {target ? (
                <NavLink
                  to={linkTo(target.to)}
                  hash={target.hash}
                  isCurrent={isActive}
                  onClick={() => {
                    onNavigate?.(target.to ?? PATHS.home)
                  }}
                  className={cn(
                    itemClasses,
                    'rounded-lg transition-colors hover:text-text-accent',
                    isActive ? 'font-bold text-text-accent' : 'font-normal text-foreground',
                  )}
                >
                  {item.label}
                  {isActive && isHorizontal ? (
                    <img
                      src={underlineSrc}
                      alt=""
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] w-full"
                    />
                  ) : null}
                </NavLink>
              ) : (
                <ComingSoon className={cn(itemClasses, 'text-text-secondary')}>
                  {item.label}
                </ComingSoon>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
