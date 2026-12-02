/**
 * Caminhos das rotas do app. `login`, `register` e `checkout` já existem na árvore de rotas
 * (Passo 7) e são literais: o `to` do TanStack volta a ser checado pelo compilador. `cart`
 * (Passo 11) e `profile` (Passo 12) seguem como `string` até os arquivos de rota existirem;
 * `account`, `nft` e `orders` são só prefixos de seção (não são rotas por si), usados em nav.ts.
 */
/**
 * Caminho de uma rota que ainda não existe na árvore (o `to` tipado do TanStack o recusaria). É uma
 * `string` marcada: serve a `Link` e a comparações, mas uma string qualquer não é atribuível a ela,
 * então `NavTarget` não vira "qualquer string".
 */
export type PendingPath = string & { readonly __pendingRoute: true }

export const PATHS = {
  home: '/',
  login: '/login',
  register: '/register',
  checkout: '/checkout',
  account: '/account',
  nft: '/nft',
  orders: '/orders',
  // TODO(step-11): estreitar para '/cart' quando a rota existir.
  cart: '/cart' as PendingPath,
  // TODO(step-12): estreitar para '/account/profile' quando a rota existir.
  profile: '/account/profile' as PendingPath,
} as const

/**
 * Detalhe de um NFT. A rota `/nft/$nftId` nasce no Passo 9; até lá o caminho é `PendingPath`
 * (o `Link` tipado ainda não a conhece).
 * TODO(step-9): trocar por `to="/nft/$nftId"` com `params` e remover esta função.
 */
export function nftPath(id: string): PendingPath {
  return `${PATHS.nft}/${encodeURIComponent(id)}` as PendingPath
}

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
  '/account/*',
  '/explorer/tx/:hash',
]

/** Rotas que exigem sessão (os guards de `beforeLoad` e o `closeTarget` do diálogo usam a lista). */
export const PRIVATE_ROUTE_PATTERNS: readonly string[] = ['/checkout', '/orders/*', '/account/*']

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

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_ROUTE_PATTERNS.some((pattern) => matchesPattern(pathname, pattern))
}

export function isAuthPath(pathname: string): boolean {
  return matchesPattern(pathname, PATHS.login) || matchesPattern(pathname, PATHS.register)
}
