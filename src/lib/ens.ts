/**
 * Nome ENS nos formulários (Figma: seletor ".eth" + campo): o campo guarda só o rótulo e o contrato
 * recebe `rótulo.eth`. Funções puras, sem React.
 */

const SUFFIX = /\.eth$/i

/** Valor do campo a partir do ENS completo (`ana.eth` → `ana`). */
export function ensLabelOf(ensName: string): string {
  return ensName.replace(SUFFIX, '')
}

/** ENS completo a partir do que o usuário digitou; vazio continua vazio (campo obrigatório). */
export function ensFromLabel(label: string): string {
  const base = label.trim().replace(SUFFIX, '').trim().toLowerCase()
  return base === '' ? '' : `${base}.eth`
}
