/**
 * Leitor mínimo de `multipart/form-data` (só campos com `filename`). Existe porque
 * `Request.formData()` do undici falha sob o ambiente jsdom dos testes; este parser roda igual
 * no navegador, no jsdom e no Node.
 */

export interface MultipartFile {
  /** Nome do campo (`name="file"`). */
  field: string
  filename: string
  type: string
  bytes: Uint8Array<ArrayBuffer>
}

const CRLF = [0x0d, 0x0a]
const HEADER_END = [0x0d, 0x0a, 0x0d, 0x0a]
const DASH = 0x2d

function indexOfBytes(haystack: Uint8Array, needle: readonly number[], from: number): number {
  const first = needle[0]
  const last = haystack.length - needle.length
  for (let i = from; i <= last; i += 1) {
    if (haystack[i] !== first) continue
    let matches = true
    for (let j = 1; j < needle.length && matches; j += 1) matches = haystack[i + j] === needle[j]
    if (matches) return i
  }
  return -1
}

function boundaryOf(contentType: string | null): string | null {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType ?? '')
  return match?.[1] ?? match?.[2] ?? null
}

function headerValue(headers: string, name: string): string | null {
  const line = headers
    .split('\r\n')
    .find((candidate) => candidate.toLowerCase().startsWith(`${name}:`))
  return line ? line.slice(name.length + 1).trim() : null
}

function quoted(source: string, key: string): string | null {
  return new RegExp(`${key}="([^"]*)"`, 'i').exec(source)?.[1] ?? null
}

export function parseMultipartFiles(
  body: Uint8Array<ArrayBuffer>,
  contentType: string | null,
): MultipartFile[] {
  const boundary = boundaryOf(contentType)
  if (boundary === null) return []
  const delimiter = Array.from(new TextEncoder().encode(`--${boundary}`))
  const files: MultipartFile[] = []

  let position = indexOfBytes(body, delimiter, 0)
  while (position !== -1) {
    const start = position + delimiter.length
    if (body[start] === DASH && body[start + 1] === DASH) break
    const headersStart = start + CRLF.length
    const headersEnd = indexOfBytes(body, HEADER_END, headersStart)
    const next =
      headersEnd === -1 ? -1 : indexOfBytes(body, delimiter, headersEnd + HEADER_END.length)
    if (headersEnd === -1 || next === -1) break

    const headers = new TextDecoder().decode(body.subarray(headersStart, headersEnd))
    const disposition = headerValue(headers, 'content-disposition') ?? ''
    const field = quoted(disposition, 'name')
    const filename = quoted(disposition, 'filename')
    if (field !== null && filename !== null) {
      files.push({
        field,
        filename,
        type: headerValue(headers, 'content-type') ?? '',
        bytes: body.slice(headersEnd + HEADER_END.length, next - CRLF.length),
      })
    }
    position = next
  }
  return files
}
