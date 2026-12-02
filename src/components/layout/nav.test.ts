import { describe, expect, it } from 'vitest'
import { getActiveNavItem, NAV_ITEMS } from './nav'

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
