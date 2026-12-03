export const PATHS = {
  home: '/',
  login: '/login',
  register: '/register',
  checkout: '/checkout',
  account: '/account',
  nft: '/nft',
  orders: '/orders',
  cart: '/cart',
  profile: '/account/profile',
} as const

export const KNOWN_ROUTE_PATTERNS: readonly string[] = [
  '/',
  '/nft/:id',
  '/cart',
  '/checkout',
  '/orders/:id',
  '/account',
  '/account/*',
  '/explorer/tx/:hash',
]

export const PRIVATE_ROUTE_PATTERNS: readonly string[] = [
  '/checkout',
  '/orders/*',
  '/account',
  '/account/*',
]

function segmentsOf(pathname: string): string[] | null {
  if (!pathname.startsWith('/') || pathname.includes('//')) return null
  const trimmed = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  if (trimmed === '/') return []
  const parts = trimmed.slice(1).split('/')
  return parts.includes('') ? null : parts
}

function matchesPattern(pathname: string, pattern: string): boolean {
  const parts = segmentsOf(pathname)
  const expected = segmentsOf(pattern)
  if (parts === null || expected === null) return false
  const hasWildcard = expected.at(-1) === '*'
  if (hasWildcard ? parts.length < expected.length : parts.length !== expected.length) return false
  return expected.every(
    (segment, index) => segment === '*' || segment.startsWith(':') || segment === parts[index],
  )
}

export function isKnownPath(pathname: string): boolean {
  return KNOWN_ROUTE_PATTERNS.some((pattern) => matchesPattern(pathname, pattern))
}

export function isNftDetailPath(pathname: string): boolean {
  return matchesPattern(pathname, '/nft/:id')
}

export function isCartFlowPath(pathname: string): boolean {
  return matchesPattern(pathname, PATHS.cart) || matchesPattern(pathname, PATHS.checkout)
}

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_ROUTE_PATTERNS.some((pattern) => matchesPattern(pathname, pattern))
}

export function isAuthPath(pathname: string): boolean {
  return matchesPattern(pathname, PATHS.login) || matchesPattern(pathname, PATHS.register)
}
