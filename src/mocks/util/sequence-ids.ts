import type { MockDbState, SeqKey } from '@/mocks/db/types'

/** Próximo id sequencial (`ord_000002`): determinístico, vem do DB. Muta o rascunho da transação. */
export function nextId(draft: Pick<MockDbState, 'seq'>, key: SeqKey): string {
  draft.seq[key] += 1
  return `${key}_${String(draft.seq[key]).padStart(6, '0')}`
}

/** O id que `nextId` devolverá a seguir, sem consumir o contador (para calcular o hash antes). */
export function peekNextId(state: Pick<MockDbState, 'seq'>, key: SeqKey): string {
  return `${key}_${String(state.seq[key] + 1).padStart(6, '0')}`
}
