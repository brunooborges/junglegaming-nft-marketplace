import { describe, expect, it } from 'vitest'
import {
  PBKDF2_ITERATIONS,
  createPasswordRecord,
  derivePasswordHash,
  verifyPassword,
} from './password'

describe('password hashing (PBKDF2-SHA-256)', () => {
  it('derives a stable 64-hex hash for the same password and salt', async () => {
    const salt = '00112233445566778899aabbccddeeff'
    const a = await derivePasswordHash('Senha@123', salt, PBKDF2_ITERATIONS)
    const b = await derivePasswordHash('Senha@123', salt, PBKDF2_ITERATIONS)

    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })

  it('creates a record with a random salt and verifies only the right password', async () => {
    const record = await createPasswordRecord('Senha@123')
    const other = await createPasswordRecord('Senha@123')

    expect(record.iterations).toBe(100_000)
    expect(record.salt).toMatch(/^[0-9a-f]{32}$/)
    expect(record.salt).not.toBe(other.salt)
    expect(await verifyPassword('Senha@123', record)).toBe(true)
    expect(await verifyPassword('senha@123', record)).toBe(false)
    expect(record.hash).not.toContain('Senha')
  })
})
