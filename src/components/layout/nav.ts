export type NavSection = 'home' | 'market'

export interface NavItem {
  label: string
  /** Section this item represents; used to derive the active item from the route. */
  section: NavSection | null
  /** Link target, or `null` for items that are out of scope and must not fake functionality. */
  to: { to: string; hash?: string } | null
}

/** Header/menu items from Figma. Criadores and Aprenda are out of scope (brief §3): no target. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Início', section: 'home', to: { to: '/' } },
  { label: 'Mercado', section: 'market', to: { to: '/', hash: 'catalogo' } },
  { label: 'Criadores', section: null, to: null },
  { label: 'Aprenda', section: null, to: null },
]

const HOME_PREFIXES = ['/login', '/register', '/account']
const MARKET_PREFIXES = ['/nft', '/cart', '/checkout', '/orders']

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function normalize(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
}

/**
 * Figma header notes: "Home" is active on Início, sign-in, sign-up, profile and wallets;
 * "Market" is active on the four Mercado-flow screens (detail, cart, checkout, confirmation).
 */
export function getActiveNavItem(pathname: string): NavSection | null {
  const path = normalize(pathname)
  if (path === '/' || HOME_PREFIXES.some((prefix) => matchesPrefix(path, prefix))) return 'home'
  if (MARKET_PREFIXES.some((prefix) => matchesPrefix(path, prefix))) return 'market'
  return null
}

/** Tab bar highlights only the exact area the tab leads to. */
export type TabId = 'home' | 'cart' | 'account'

export function getActiveTab(pathname: string): TabId | null {
  const path = normalize(pathname)
  if (path === '/') return 'home'
  if (matchesPrefix(path, '/cart')) return 'cart'
  if (matchesPrefix(path, '/account')) return 'account'
  return null
}

/** Accessible name of the cart link, including the item count when there is one. */
export function getCartLabel(count: number | undefined): string {
  if (!isVisibleCartCount(count)) return 'Carrinho'
  return `Carrinho, ${String(count)} ${count === 1 ? 'item' : 'itens'}`
}

export function isVisibleCartCount(count: number | undefined): count is number {
  return count !== undefined && Number.isInteger(count) && count > 0
}

const MAX_BADGE_COUNT = 99

export function formatCartBadge(count: number): string {
  return count > MAX_BADGE_COUNT ? `${String(MAX_BADGE_COUNT)}+` : String(count)
}
