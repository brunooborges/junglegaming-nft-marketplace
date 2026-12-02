const SHORT_HASH_HEAD = 6
const SHORT_HASH_TAIL = 4

/** `0xabb9c8…6430`: cabeça e cauda do hash (o hash inteiro continua no recibo). */
export function shortHash(hash: string): string {
  return `${hash.slice(0, SHORT_HASH_HEAD + 2)}…${hash.slice(-SHORT_HASH_TAIL)}`
}

/** `29 Jul, 2026` (Figma), em UTC para não depender do fuso de quem vê. */
export function formatReceiptDate(iso: string): string {
  const date = new Date(iso)
  const part = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' }).format(date)
  const month = part({ month: 'short' }).replace('.', '')
  return `${part({ day: '2-digit' })} ${month.charAt(0).toUpperCase()}${month.slice(1)}, ${part({ year: 'numeric' })}`
}
