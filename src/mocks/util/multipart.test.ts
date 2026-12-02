import { describe, expect, it } from 'vitest'
import { parseMultipartFiles } from './multipart'

const enc = new TextEncoder()

function build(
  boundary: string,
  parts: { head: string; bytes: number[] }[],
): Uint8Array<ArrayBuffer> {
  const chunks: number[] = []
  for (const part of parts) {
    chunks.push(...enc.encode(`--${boundary}\r\n${part.head}\r\n\r\n`), ...part.bytes, 0x0d, 0x0a)
  }
  chunks.push(...enc.encode(`--${boundary}--\r\n`))
  return new Uint8Array(chunks)
}

describe('parseMultipartFiles', () => {
  it('extracts the bytes, type and names of a file part, keeping binary content intact', () => {
    const binary = [0x89, 0x50, 0x0d, 0x0a, 0x00, 0xff, 0x2d, 0x2d]
    const body = build('XYZ', [
      { head: 'Content-Disposition: form-data; name="nota"', bytes: [0x61] },
      {
        head: 'Content-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png',
        bytes: binary,
      },
    ])

    const files = parseMultipartFiles(body, 'multipart/form-data; boundary=XYZ')

    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({ field: 'file', filename: 'a.png', type: 'image/png' })
    expect(Array.from(files[0]?.bytes ?? [])).toEqual(binary)
  })

  it('accepts a quoted boundary and several files', () => {
    const body = build('b-1', [
      { head: 'Content-Disposition: form-data; name="a"; filename="1"', bytes: [1] },
      {
        head: 'Content-Disposition: form-data; name="b"; filename="2"\r\nContent-Type: image/webp',
        bytes: [2, 3],
      },
    ])

    const files = parseMultipartFiles(body, 'multipart/form-data; boundary="b-1"')

    expect(files.map((file) => [file.field, file.type, file.bytes.length])).toEqual([
      ['a', '', 1],
      ['b', 'image/webp', 2],
    ])
  })

  it('returns nothing without a boundary, without file parts or for truncated bodies', () => {
    const body = build('B', [{ head: 'Content-Disposition: form-data; name="x"', bytes: [1] }])

    expect(parseMultipartFiles(body, 'multipart/form-data')).toEqual([])
    expect(parseMultipartFiles(body, null)).toEqual([])
    expect(parseMultipartFiles(body, 'multipart/form-data; boundary=B')).toEqual([])
    expect(
      parseMultipartFiles(
        enc.encode('--B\r\nContent-Disposition: form-data; name="f"; filename="x"'),
        'multipart/form-data; boundary=B',
      ),
    ).toEqual([])
    expect(parseMultipartFiles(new Uint8Array(), 'multipart/form-data; boundary=B')).toEqual([])
  })
})
