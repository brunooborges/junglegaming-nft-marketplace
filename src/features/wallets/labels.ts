import { NETWORKS, WALLET_TYPES } from '@/contracts'
import { NETWORK_LABELS, WALLET_TYPE_LABELS } from '@/lib/labels'
import type { WalletField } from './form'

export const NETWORK_OPTIONS = NETWORKS.map((value) => ({ value, label: NETWORK_LABELS[value] }))
export const WALLET_TYPE_OPTIONS = WALLET_TYPES.map((value) => ({
  value,
  label: WALLET_TYPE_LABELS[value],
}))

export const walletFieldId = (idPrefix: string, field: WalletField): string =>
  `${idPrefix}-${field}`
