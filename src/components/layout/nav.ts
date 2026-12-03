import type { LinkProps } from '@tanstack/react-router'
import { PATHS } from '@/lib/paths'

export type NavTarget = LinkProps['to']

export type NavSection = 'home' | 'market'

export interface NavItem {
  label: string

  section: NavSection | null

  to: { to: NavTarget; hash?: string } | null
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Início', section: 'home', to: { to: PATHS.home } },
  { label: 'Mercado', section: 'market', to: { to: PATHS.home, hash: 'catalogo' } },
  { label: 'Criadores', section: null, to: null },
  { label: 'Aprenda', section: null, to: null },
]

const HOME_PREFIXES: readonly string[] = [PATHS.login, PATHS.register, PATHS.account]
const MARKET_PREFIXES: readonly string[] = [PATHS.nft, PATHS.cart, PATHS.checkout, PATHS.orders]

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function normalize(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
}

export function getActiveNavItem(pathname: string): NavSection | null {
  const path = normalize(pathname)
  if (path === PATHS.home || HOME_PREFIXES.some((prefix) => matchesPrefix(path, prefix)))
    return 'home'
  if (MARKET_PREFIXES.some((prefix) => matchesPrefix(path, prefix))) return 'market'
  return null
}

export type TabId = 'home' | 'cart' | 'account'

export function getActiveTab(pathname: string): TabId | null {
  const path = normalize(pathname)
  if (path === PATHS.home) return 'home'
  if (matchesPrefix(path, PATHS.cart)) return 'cart'
  if (matchesPrefix(path, PATHS.account)) return 'account'
  return null
}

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
