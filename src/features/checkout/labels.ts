import type { Network, WalletType } from '@/contracts'
import type { FormField } from './form'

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

/** `id` do controle de cada campo (foco depois de uma validação que falhou). */
export const fieldId = (field: FormField): string => `checkout-${field}`
