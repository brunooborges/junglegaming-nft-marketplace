/** Minúsculas e sem acentos: busca do catálogo "sem diferenciar caixa/acentos". */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}
