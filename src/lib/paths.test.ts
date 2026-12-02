import { describe, expect, it } from 'vitest'
import {
  nftPath,
  isAuthPath,
  isKnownPath,
  isPrivatePath,
  KNOWN_ROUTE_PATTERNS,
  PATHS,
  PRIVATE_ROUTE_PATTERNS,
} from './paths'

describe('PATHS', () => {
  it('keeps the auth and checkout paths as route literals', () => {
    // Em compilação: `to` precisa seguir literal para o TanStack checar contra a árvore de rotas.
    const login: '/login' = PATHS.login
    const register: '/register' = PATHS.register
    const checkout: '/checkout' = PATHS.checkout
    const home: '/' = PATHS.home
    expect([login, register, checkout, home]).toEqual(['/login', '/register', '/checkout', '/'])
  })

  it('exposes the prefixes nav.ts derives its sections from', () => {
    expect(PATHS.account).toBe('/account')
    expect(PATHS.nft).toBe('/nft')
    expect(PATHS.orders).toBe('/orders')
    expect(PATHS.cart).toBe('/cart')
    expect(PATHS.profile).toBe('/account/profile')
  })
})

describe('isKnownPath', () => {
  it.each([
    '/',
    '/nft/nft_001',
    '/cart',
    '/cart/',
    '/checkout',
    '/orders/ord_a_0001',
    '/account/profile',
    '/account/wallets',
    '/explorer/tx/0xabc',
  ])('knows %s', (pathname) => {
    expect(isKnownPath(pathname)).toBe(true)
  })

  it.each([
    '/nft',
    '/nft/a/b',
    '/orders',
    '/explorer',
    '/rota-que-nao-existe',
    '/carteira',
    '',
    '//checkout',
    '///',
    '//',
    '/nft//x',
    '/account//profile',
    '/explorer//tx/0x1',
  ])('does not know %j', (pathname) => {
    expect(isKnownPath(pathname)).toBe(false)
  })

  it('lists the patterns the redirect check uses', () => {
    expect(KNOWN_ROUTE_PATTERNS).toContain('/checkout')
    expect(PRIVATE_ROUTE_PATTERNS).toEqual(['/checkout', '/orders/*', '/account/*'])
  })
})

describe('isPrivatePath', () => {
  it.each(['/checkout', '/orders/ord_1', '/account/profile', '/checkout/'])(
    'treats %s as private',
    (pathname) => {
      expect(isPrivatePath(pathname)).toBe(true)
    },
  )

  it.each(['/', '/cart', '/nft/nft_001', '/login', '/explorer/tx/0x1', '//checkout'])(
    'treats %s as public',
    (pathname) => {
      expect(isPrivatePath(pathname)).toBe(false)
    },
  )
})

describe('isAuthPath', () => {
  it.each(['/login', '/register', '/login/'])('is true for %s', (pathname) => {
    expect(isAuthPath(pathname)).toBe(true)
  })

  it.each(['/', '/loginx', '/checkout', '//login', '/login//'])('is false for %s', (pathname) => {
    expect(isAuthPath(pathname)).toBe(false)
  })
})

describe('nftPath', () => {
  it('builds the detail path of an NFT and encodes the id as one segment', () => {
    expect(nftPath('nft_001')).toBe('/nft/nft_001')
    expect(nftPath('a/b c')).toBe('/nft/a%2Fb%20c')
  })

  it('always yields a known route', () => {
    expect(isKnownPath(nftPath('nft_042'))).toBe(true)
  })
})
