import { describe, expect, it } from 'vitest'
import { sanitizeRedirect } from './redirect'

describe('sanitizeRedirect', () => {
  it.each([
    ['/', '/'],
    ['/checkout', '/checkout'],
    ['/nft/nft_001?x=1#a', '/nft/nft_001?x=1#a'],
    ['/?tab=new&page=2', '/?tab=new&page=2'],
    ['/account/profile', '/account/profile'],
  ])('keeps the internal known path %s', (raw, expected) => {
    expect(sanitizeRedirect(raw)).toBe(expected)
  })

  it.each([
    ['protocol-relative', '//evil.com'],
    ['backslash after slash', '/\\evil.com'],
    ['backslash anywhere', '/nft/a\\b'],
    ['absolute https URL', 'https://evil.com/checkout'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['encoded double slash', '/%2F%2Fevil.com'],
    ['newline injection', '/checkout\nSet-Cookie: x=1'],
    ['carriage return', '/checkout\r'],
    ['tab', '/check\tout'],
    ['null byte', '/checkout\u0000'],
    ['unknown route', '/nao-existe'],
    ['relative path', 'checkout'],
    ['empty string', ''],
    ['login loop', '/login'],
    ['register loop', '/register?redirect=%2Fcheckout'],
    ['login loop with slash', '/login/'],
    // O `new URL` normaliza segmentos de ponto: estes viram `//checkout`, `//cart`… (protocol-relative).
    ['dot segment to empty path', '/.//checkout'],
    ['dot-dot then empty', '/..//cart'],
    ['nested dot-dot then empty', '/nft/../..//cart'],
    ['encoded dot-dot then empty', '/%2e%2e//cart'],
    ['mixed dot-dot then empty', '/a/..//account/x'],
    ['dot-dot with three slashes', '/..///'],
    ['empty segment inside a known route', '/nft//nft_001'],
    ['double slash after a known prefix', '/account//profile'],
  ])('falls back to "/" for %s', (_label, raw) => {
    expect(sanitizeRedirect(raw)).toBe('/')
  })

  it('never returns a path that browsers read as protocol-relative', () => {
    const hostile = [
      '/.//checkout',
      '/..//cart',
      '/nft/../..//cart',
      '/%2e%2e//cart',
      '/a/..//account/x',
      '/..///',
      '/.//',
      '/./\\evil.com',
      '//evil.com',
      '/\\evil.com',
      '/%2E%2E//%2E%2E//evil.com',
      '/checkout/..//..//',
      '/././/./cart',
    ]
    for (const raw of hostile) {
      expect(sanitizeRedirect(raw), raw).not.toMatch(/^\/[\\/]/)
    }
  })

  it('rejects values longer than 2048 characters', () => {
    expect(sanitizeRedirect(`/checkout?x=${'a'.repeat(3000)}`)).toBe('/')
  })

  it.each([undefined, null, 42, {}, ['/checkout'], true])('falls back to "/" for %j', (raw) => {
    expect(sanitizeRedirect(raw)).toBe('/')
  })

  it('accepts a custom route predicate', () => {
    expect(sanitizeRedirect('/qualquer', () => true)).toBe('/qualquer')
    expect(sanitizeRedirect('/checkout', () => false)).toBe('/')
  })

  it('still rejects auth paths with a permissive predicate', () => {
    expect(sanitizeRedirect('/login', () => true)).toBe('/')
  })
})
