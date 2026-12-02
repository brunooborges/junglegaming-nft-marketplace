/** Valor garantido: falha com mensagem clara em vez de propagar `undefined` (substitui `!`). */
export function must<T>(value: T | null | undefined, what = 'valor'): T {
  if (value === null || value === undefined) throw new Error(`${what} ausente`)
  return value
}
