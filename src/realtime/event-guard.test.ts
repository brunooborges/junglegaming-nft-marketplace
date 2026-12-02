import { describe, expect, it } from 'vitest'
import { createEventGuard } from './event-guard'

describe('createEventGuard', () => {
  describe('event ids', () => {
    it('reports an id as unseen until it is marked', () => {
      const guard = createEventGuard()

      expect(guard.hasSeen('a')).toBe(false)
      guard.markSeen('a')

      expect(guard.hasSeen('a')).toBe(true)
      expect(guard.hasSeen('b')).toBe(false)
    })

    it('evicts the least recently used ids beyond the capacity', () => {
      const guard = createEventGuard({ maxEventIds: 3 })
      guard.markSeen('a')
      guard.markSeen('b')
      guard.markSeen('c')
      // Rever `a` (um duplicado) a torna a mais recente: `b` passa a ser a mais antiga.
      expect(guard.hasSeen('a')).toBe(true)

      guard.markSeen('d')

      expect(guard.hasSeen('b')).toBe(false)
      expect(guard.hasSeen('a')).toBe(true)
      expect(guard.hasSeen('c')).toBe(true)
      expect(guard.hasSeen('d')).toBe(true)
    })

    it('keeps 500 ids by default', () => {
      const guard = createEventGuard()
      for (let index = 0; index < 501; index += 1) guard.markSeen(`id-${String(index)}`)

      expect(guard.hasSeen('id-0')).toBe(false)
      expect(guard.hasSeen('id-1')).toBe(true)
      expect(guard.hasSeen('id-500')).toBe(true)
    })
  })

  describe('resource versions', () => {
    it('accepts only strictly increasing versions per resource', () => {
      const guard = createEventGuard()

      expect(guard.acceptVersion('nft:1', 2)).toBe(true)
      expect(guard.acceptVersion('nft:1', 2)).toBe(false)
      expect(guard.acceptVersion('nft:1', 1)).toBe(false)
      expect(guard.acceptVersion('nft:1', 5)).toBe(true)
      expect(guard.acceptVersion('nft:1', 3)).toBe(false)
    })

    it('tracks resources independently', () => {
      const guard = createEventGuard()
      guard.acceptVersion('nft:1', 9)

      expect(guard.acceptVersion('nft:2', 1)).toBe(true)
      expect(guard.acceptVersion('order:1', 1)).toBe(true)
    })

    it('forgets the versions that match a predicate and keeps the others', () => {
      const guard = createEventGuard()
      guard.acceptVersion('nft:1', 4)
      guard.acceptVersion('order:1', 2)

      guard.forgetVersions((key) => key.startsWith('order:'))

      expect(guard.acceptVersion('order:1', 1)).toBe(true)
      expect(guard.acceptVersion('nft:1', 4)).toBe(false)
    })

    it('bounds the number of tracked resources, dropping the least recently used', () => {
      const guard = createEventGuard({ maxResources: 2 })
      guard.acceptVersion('nft:1', 3)
      guard.acceptVersion('nft:2', 3)
      guard.acceptVersion('nft:3', 3)

      // `nft:1` foi esquecido (o mais antigo); os outros seguem protegidos.
      expect(guard.acceptVersion('nft:1', 1)).toBe(true)
      expect(guard.acceptVersion('nft:3', 3)).toBe(false)
    })
  })
})
