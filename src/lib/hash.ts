/**
 * Hashes canônicos (docs/contracts.md §5.3). `canonicalJson` ordena as chaves em qualquer
 * profundidade e descarta `undefined`; `sha256Hex` usa WebCrypto (browser e Node ≥ 22).
 */

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => (item === undefined ? null : canonicalize(item)))
  }
  if (typeof value === 'object' && value !== null) {
    const source = value as Record<string, unknown>
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(source).sort()) {
      const item = source[key]
      if (item !== undefined) sorted[key] = canonicalize(item)
    }
    return sorted
  }
  return value
}

/** JSON com chaves ordenadas (determinístico para hashing). */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value))
}

/** SHA-256 em hexadecimal minúsculo do texto UTF-8. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
