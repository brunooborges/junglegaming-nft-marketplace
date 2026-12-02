import { AVATAR_SIZE, type AvatarEncoder } from './avatar'

/**
 * Codificador de avatar do navegador: recorta ao centro (cover) em 256×256 e gera WebP, com PNG
 * como alternativa quando o navegador não codifica WebP. Guarda como data URL, que cabe no
 * `localStorage`. Excluído da cobertura: depende de `createImageBitmap` e `OffscreenCanvas`.
 */

const WEBP_QUALITY = 0.85

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '')
    }
    reader.onerror = () => {
      reject(reader.error ?? new Error('Falha ao ler a imagem'))
    }
    reader.readAsDataURL(blob)
  })
}

export const browserAvatarEncoder: AvatarEncoder = async (file) => {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = new OffscreenCanvas(AVATAR_SIZE, AVATAR_SIZE)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D indisponível')
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE,
  )
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: WEBP_QUALITY })
  return toDataUrl(blob)
}
