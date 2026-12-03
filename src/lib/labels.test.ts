import { describe, expect, it } from 'vitest'
import { DeclineReasonSchema, NETWORKS, WALLET_TYPES } from '@/contracts'
import {
  DECLINE_REASON_FRAGMENTS,
  DECLINE_REASON_SENTENCES,
  NETWORK_LABELS,
  WALLET_TYPE_LABELS,
} from './labels'

describe('labels', () => {
  it('cover every value of the contract enums', () => {
    expect(Object.keys(NETWORK_LABELS).sort()).toEqual([...NETWORKS].sort())
    expect(Object.keys(WALLET_TYPE_LABELS).sort()).toEqual([...WALLET_TYPES].sort())
    expect(Object.keys(DECLINE_REASON_SENTENCES).sort()).toEqual(
      [...DeclineReasonSchema.options].sort(),
    )
    expect(Object.keys(DECLINE_REASON_FRAGMENTS).sort()).toEqual(
      [...DeclineReasonSchema.options].sort(),
    )
  })

  it('names the networks and wallets as the Figma does', () => {
    expect(NETWORK_LABELS.polygon).toBe('Polygon')
    expect(WALLET_TYPE_LABELS.coinbase).toBe('Coinbase Wallet')
  })
})
