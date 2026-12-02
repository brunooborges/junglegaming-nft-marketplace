import type { PasswordRecord } from '@/mocks/db/types'

/** PBKDF2-SHA-256 via WebCrypto, 100 000 iterações, salt por usuário (docs/contracts.md §4.1). */
export const PBKDF2_ITERATIONS = 100_000
const KEY_BITS = 256
const SALT_BYTES = 16

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2))
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return bytes
}

export async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations: number,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations },
    key,
    KEY_BITS,
  )
  return toHex(new Uint8Array(bits))
}

/** Novo registro com salt aleatório (cadastro e troca de senha). */
export async function createPasswordRecord(password: string): Promise<PasswordRecord> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(SALT_BYTES)))
  return {
    hash: await derivePasswordHash(password, salt, PBKDF2_ITERATIONS),
    salt,
    iterations: PBKDF2_ITERATIONS,
  }
}

export async function verifyPassword(password: string, record: PasswordRecord): Promise<boolean> {
  return (await derivePasswordHash(password, record.salt, record.iterations)) === record.hash
}
