/**
 * Caminhos das rotas do app. Todas as telas existem na árvore de rotas: `login`, `register`,
 * `checkout`, `cart` e `profile` são literais (o `to` do TanStack é checado pelo compilador);
 * `account`, `nft` e `orders` são só prefixos de seção (não são rotas por si), usados em nav.ts.
 * O detalhe do NFT (`/nft/$nftId`, Passo 9) é uma rota real: links usam `to="/nft/$nftId"`.
 */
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

/**
 * Rotas conhecidas (ARCHITECTURE.md §3), usadas para validar `redirect`. `:x` casa um segmento e
 * `*` (no fim) casa um ou mais. Login e cadastro ficam de fora: um `redirect` para eles faria laço.
 */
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

/** Rotas que exigem sessão (os guards de `beforeLoad` e o `closeTarget` do diálogo usam a lista). */
export const PRIVATE_ROUTE_PATTERNS: readonly string[] = [
  '/checkout',
  '/orders/*',
  '/account',
  '/account/*',
]

/**
 * Segmentos de um pathname: aceita uma barra final e rejeita (`null`) o que não começa com `/` ou
 * tem segmento vazio. `//checkout` NÃO é `/checkout`: um caminho que começa com `//` é lido pelo
 * navegador como URL relativa ao protocolo (outro host).
 */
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

/** Detalhe de um NFT (`/nft/$nftId`): no mobile ele tem tela própria, sem cabeçalho, rodapé nem tab bar. */
export function isNftDetailPath(pathname: string): boolean {
  return matchesPattern(pathname, '/nft/:id')
}

/**
 * Carrinho e pagamento (`/cart`, `/checkout`): no mobile são telas cheias (o quadro não tem cabeçalho,
 * rodapé nem tab bar) e, no desktop, o cabeçalho não traz a linha divisória do início.
 */
export function isCartFlowPath(pathname: string): boolean {
  return matchesPattern(pathname, PATHS.cart) || matchesPattern(pathname, PATHS.checkout)
}

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_ROUTE_PATTERNS.some((pattern) => matchesPattern(pathname, pattern))
}

export function isAuthPath(pathname: string): boolean {
  return matchesPattern(pathname, PATHS.login) || matchesPattern(pathname, PATHS.register)
}
