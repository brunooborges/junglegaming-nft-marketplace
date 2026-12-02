import { cn } from 'cn'
import badgeSrc from '@/assets/figma/cart-badge.svg'
import cartSrc from '@/assets/figma/icon-cart.svg'
import { PATHS } from '@/lib/paths'
import { NavLink } from './NavLink'
import { formatCartBadge, getCartLabel, isVisibleCartCount, linkTo } from './nav'

interface CartLinkProps {
  /** Items in the cart; the badge renders only when this is a positive integer. */
  count?: number
  className?: string
}

/** Header cart link: icon 24x24 + Figma badge. The accessible name carries the exact count. */
export function CartLink({ count, className }: CartLinkProps) {
  return (
    <NavLink
      to={linkTo(PATHS.cart)}
      aria-label={getCartLabel(count)}
      className={cn(
        'relative isolate inline-flex h-6 w-[31px] items-center justify-start after:absolute after:-inset-2.5 after:-z-10 after:rounded-lg after:transition-colors hover:after:bg-surface-raised',
        className,
      )}
    >
      <span className="relative inline-flex size-6">
        <img src={cartSrc} alt="" className="size-6" />
        {isVisibleCartCount(count) ? (
          <span
            data-testid="cart-badge"
            aria-hidden="true"
            className="absolute top-[-3px] left-[15px] inline-flex h-4 min-w-4 items-center justify-center px-px text-tiny/4 font-medium text-primary-foreground"
          >
            <img src={badgeSrc} alt="" className="absolute inset-0 size-full" />
            <span className="relative">{formatCartBadge(count)}</span>
          </span>
        ) : null}
      </span>
    </NavLink>
  )
}
