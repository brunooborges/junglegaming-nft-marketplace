import { describe, expect, it } from 'vitest'
import { ensFromLabel, ensLabelOf } from './ens'

describe('ensLabelOf', () => {
  it('removes the .eth suffix shown by the field', () => {
    expect(ensLabelOf('ana.eth')).toBe('ana')
    expect(ensLabelOf('Ana.ETH')).toBe('Ana')
  })

  it('keeps a value that has no suffix', () => {
    expect(ensLabelOf('ana')).toBe('ana')
    expect(ensLabelOf('')).toBe('')
  })
})

describe('ensFromLabel', () => {
  it('appends .eth to the typed label, trimmed and lower-cased', () => {
    expect(ensFromLabel('  Ana ')).toBe('ana.eth')
  })

  it('does not duplicate a suffix typed by the user', () => {
    expect(ensFromLabel('ana.eth')).toBe('ana.eth')
    expect(ensFromLabel('ana.ETH ')).toBe('ana.eth')
  })

  it('returns an empty string for an empty label so "required" can be reported', () => {
    expect(ensFromLabel('')).toBe('')
    expect(ensFromLabel('   ')).toBe('')
    expect(ensFromLabel('.eth')).toBe('')
  })
})
