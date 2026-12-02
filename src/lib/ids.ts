const UUID_VERSION_4 = 0x40
const UUID_VARIANT_RFC4122 = 0x80

function toHex(byte: number): string {
  return byte.toString(16).padStart(2, '0')
}

/**
 * UUID v4. `crypto.randomUUID` só existe em contextos seguros (HTTPS/localhost); em HTTP puro
 * (por exemplo, preview na rede local) cai para `getRandomValues`.
 */
export function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()

  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | UUID_VERSION_4
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | UUID_VARIANT_RFC4122
  const hex = Array.from(bytes, toHex).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
