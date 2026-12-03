import type { MockDbState, SeqKey } from '@/mocks/db/types'

export function nextId(draft: Pick<MockDbState, 'seq'>, key: SeqKey): string {
  draft.seq[key] += 1
  return `${key}_${String(draft.seq[key]).padStart(6, '0')}`
}

export function peekNextId(state: Pick<MockDbState, 'seq'>, key: SeqKey): string {
  return `${key}_${String(state.seq[key] + 1).padStart(6, '0')}`
}
