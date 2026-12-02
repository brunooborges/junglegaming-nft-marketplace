import { useRouterState } from '@tanstack/react-router'
import { cn } from 'cn'
import centerCircleSrc from '@/assets/figma/tabbar-center-circle.svg'
import shapeSrc from '@/assets/figma/tabbar-shape.svg'
import cartSrc from '@/assets/figma/tab-cart.svg'
import heartSrc from '@/assets/figma/tab-heart.svg'
import homeSrc from '@/assets/figma/tab-home.svg'
import scan1Src from '@/assets/figma/tab-scan-1.svg'
import scan2Src from '@/assets/figma/tab-scan-2.svg'
import scan3Src from '@/assets/figma/tab-scan-3.svg'
import scan4Src from '@/assets/figma/tab-scan-4.svg'
import scan5Src from '@/assets/figma/tab-scan-5.svg'
import userSrc from '@/assets/figma/tab-user.svg'
import { PATHS } from '@/lib/paths'
import { ComingSoon } from './ComingSoon'
import { MaskIcon } from './MaskIcon'
import { NavLink } from './NavLink'
import { getActiveTab, getCartLabel, linkTo, type NavTarget, type TabId } from './nav'

interface MobileTabBarProps {
  /** Items in the cart; only used for the accessible name of the cart tab. */
  cartCount?: number
}

const TAB_CLASSES = 'flex h-11 w-full items-center justify-center rounded-lg transition-colors'

function tabColor(isActive: boolean): string {
  return isActive ? 'text-text-accent' : 'text-text-secondary hover:text-text-accent'
}

interface TabLinkProps {
  to: NavTarget
  label: string
  icon: string
  tab: TabId
  active: TabId | null
}

function TabLink({ to, label, icon, tab, active }: TabLinkProps) {
  const isActive = active === tab
  return (
    <li className="flex items-center justify-center">
      <NavLink
        to={linkTo(to)}
        aria-label={label}
        isCurrent={isActive}
        className={cn(TAB_CLASSES, tabColor(isActive))}
      >
        <MaskIcon src={icon} className="size-5" />
      </NavLink>
    </li>
  )
}

/** The scan glyph is five Figma vectors: a bar and four corner brackets. */
function ScanGlyph() {
  const corner = 'absolute size-[10.3px]'
  return (
    <span aria-hidden="true" className="relative block size-[26.82px]">
      <img src={scan5Src} alt="" className={cn(corner, 'top-0 left-0')} />
      <img src={scan3Src} alt="" className={cn(corner, 'top-0 right-0')} />
      <img src={scan2Src} alt="" className={cn(corner, 'bottom-0 left-0')} />
      <img src={scan4Src} alt="" className={cn(corner, 'right-0 bottom-0')} />
      <img
        src={scan1Src}
        alt=""
        className="absolute top-1/2 left-0 h-[1.79px] w-full -translate-y-1/2"
      />
    </span>
  )
}

export function MobileTabBar({ cartCount }: MobileTabBarProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const active = getActiveTab(pathname)

  return (
    <nav
      aria-label="Navegação rápida"
      className="fixed inset-x-0 bottom-0 z-40 h-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] md:hidden"
    >
      {/* Shape: asset is 474x155 with a 30px gutter (shadow) and a 40px top margin. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-10 h-[155px] overflow-x-clip"
      >
        <img
          src={shapeSrc}
          alt=""
          className="absolute top-0 -left-[7.25%] h-full w-[114.5%] max-w-none"
        />
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[env(safe-area-inset-bottom)] bg-surface-card"
      />

      <ul className="relative grid h-full grid-cols-5 items-start pt-7">
        <TabLink to={PATHS.home} label="Início" icon={homeSrc} tab="home" active={active} />
        <li className="flex items-center justify-center">
          <ComingSoon className={cn(TAB_CLASSES, 'text-text-secondary')}>
            <MaskIcon src={heartSrc} className="size-5" />
            <span className="sr-only">Favoritos</span>
          </ComingSoon>
        </li>
        <li className="relative">
          <NavLink
            to={PATHS.home}
            hash="busca"
            aria-label="Buscar"
            className="absolute -top-[60px] left-1/2 flex size-[65px] -translate-x-1/2 items-center justify-center rounded-full"
          >
            <img src={centerCircleSrc} alt="" className="absolute inset-0 size-full" />
            <ScanGlyph />
          </NavLink>
        </li>
        <TabLink
          to={PATHS.cart}
          label={getCartLabel(cartCount ?? 0)}
          icon={cartSrc}
          tab="cart"
          active={active}
        />
        <TabLink
          to={PATHS.profile}
          label="Minha conta"
          icon={userSrc}
          tab="account"
          active={active}
        />
      </ul>
    </nav>
  )
}
