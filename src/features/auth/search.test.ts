import { describe, expect, it } from 'vitest'
import { authSearchSchema, closeTarget } from './search'

describe('authSearchSchema', () => {
  it('accepts a missing redirect and reason', () => {
    expect(authSearchSchema.parse({})).toEqual({})
  })

  it('keeps a valid internal redirect and the expired reason', () => {
    expect(authSearchSchema.parse({ redirect: '/checkout', reason: 'expired' })).toEqual({
      redirect: '/checkout',
      reason: 'expired',
    })
  })

  it.each(['//evil.com', 'https://evil.com', '/login', '/nao-existe', '/a\\b'])(
    'sanitizes the redirect %s to "/"',
    (redirect) => {
      expect(authSearchSchema.parse({ redirect })).toEqual({ redirect: '/' })
    },
  )

  it('drops a redirect that is not a string and an unknown reason', () => {
    expect(authSearchSchema.parse({ redirect: 42, reason: 'logout' })).toEqual({})
  })
})

describe('closeTarget', () => {
  it.each([undefined, '/', '/checkout', '/orders/ord_1?x=1', '/account/profile'])(
    'closing over %j leaves the private or empty target for "/"',
    (redirect) => {
      expect(closeTarget(redirect)).toBe('/')
    },
  )

  it.each(['/cart', '/nft/nft_001?x=1#a', '/?tab=new'])(
    'returns the public redirect %s untouched',
    (redirect) => {
      expect(closeTarget(redirect)).toBe(redirect)
    },
  )
})
