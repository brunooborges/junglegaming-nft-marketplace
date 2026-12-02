/** Avatar (PRF-3): tipo por assinatura de bytes e interface do codificador 256×256 WebP. */

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_SIZE = 256

export type AvatarEncoder = (file: Blob) => Promise<string>

export type AvatarType = 'png' | 'jpeg' | 'webp'

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((value, index) => bytes[offset + index] === value)

/** Detecta png/jpeg/webp pelos primeiros bytes; ignora o MIME declarado (pode ser falso). */
export function sniffImageType(bytes: Uint8Array): AvatarType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg'
  const isRiff = startsWith(bytes, [0x52, 0x49, 0x46, 0x46])
  if (isRiff && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'webp'
  return null
}
