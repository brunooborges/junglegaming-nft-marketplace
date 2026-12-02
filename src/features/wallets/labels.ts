import { NETWORKS, WALLET_TYPES, type Network, type WalletType } from '@/contracts'
import type { WalletField } from './form'

export const NETWORK_LABELS: Record<Network, string> = {
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  solana: 'Solana',
}

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  metamask: 'MetaMask',
  walletconnect: 'WalletConnect',
  coinbase: 'Coinbase Wallet',
}

export const NETWORK_OPTIONS = NETWORKS.map((value) => ({ value, label: NETWORK_LABELS[value] }))
export const WALLET_TYPE_OPTIONS = WALLET_TYPES.map((value) => ({
  value,
  label: WALLET_TYPE_LABELS[value],
}))

/** `id` do controle: o prefixo (`wallet-primary`/`wallet-secondary`) o torna único, pois os dois formulários coexistem. */
export const walletFieldId = (idPrefix: string, field: WalletField): string =>
  `${idPrefix}-${field}`
