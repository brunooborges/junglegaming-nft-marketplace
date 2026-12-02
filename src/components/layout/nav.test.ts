import { describe, expect, it } from 'vitest'
import { isKnownPath, PATHS } from '@/lib/paths'
import { getActiveNavItem, getActiveTab, NAV_ITEMS, type NavTarget } from './nav'

describe('getActiveNavItem', () => {
  it.each(['/', '/login', '/register', '/account/profile', '/account/wallets'])(
    'marks Início active on %s',
    (pathname) => {
      expect(getActiveNavItem(pathname)).toBe('home')
    },
  )

  it.each(['/nft/nft_001', '/cart', '/checkout', '/orders/ord_a_0001'])(
    'marks Mercado active on %s',
    (pathname) => {
      expect(getActiveNavItem(pathname)).toBe('market')
    },
  )

  it('marks nothing active on unknown routes', () => {
    expect(getActiveNavItem('/rota-que-nao-existe')).toBeNull()
  })

  it('ignores a trailing slash', () => {
    expect(getActiveNavItem('/cart/')).toBe('market')
  })

  it('does not match prefixes that only share characters', () => {
    expect(getActiveNavItem('/carteira')).toBeNull()
    expect(getActiveNavItem('/accounting')).toBeNull()
  })
})

describe('NAV_ITEMS', () => {
  it('lists the four Figma items in order with only two interactive', () => {
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      'Início',
      'Mercado',
      'Criadores',
      'Aprenda',
    ])
    expect(NAV_ITEMS.filter((item) => item.to !== null).map((item) => item.label)).toEqual([
      'Início',
      'Mercado',
    ])
  })
})

describe('PATHS-derived targets (no duplicated literals)', () => {
  it('points the interactive items at PATHS.home', () => {
    expect(NAV_ITEMS.flatMap((item) => (item.to ? [item.to.to] : []))).toEqual([
      PATHS.home,
      PATHS.home,
    ])
  })

  it('derives the section prefixes from PATHS', () => {
    for (const prefix of [PATHS.login, PATHS.register, PATHS.account]) {
      expect(getActiveNavItem(`${prefix}/x`)).toBe('home')
    }
    for (const prefix of [PATHS.nft, PATHS.cart, PATHS.checkout, PATHS.orders]) {
      expect(getActiveNavItem(`${prefix}/x`)).toBe('market')
    }
    expect(getActiveTab(PATHS.cart)).toBe('cart')
    expect(getActiveTab(PATHS.account)).toBe('account')
    expect(getActiveTab(PATHS.home)).toBe('home')
  })
})

describe('NavTarget', () => {
  it('does not accept an arbitrary string (compile-time)', () => {
    // @ts-expect-error uma string qualquer não é uma rota nem um PendingPath
    const invalid: NavTarget = '/rota-que-nao-existe'
    const valid: NavTarget = PATHS.cart
    expect([invalid, valid]).toHaveLength(2)
  })

  it('points every header item at a known route', () => {
    for (const item of NAV_ITEMS) {
      if (item.to !== null) expect(isKnownPath(String(item.to.to))).toBe(true)
    }
  })
})
