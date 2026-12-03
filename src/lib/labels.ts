import type { DeclineReason, Network, WalletType } from '@/contracts'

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

export const DECLINE_REASON_SENTENCES: Record<DeclineReason, string> = {
  insufficient_funds: 'Saldo insuficiente na carteira.',
  signature_rejected: 'A assinatura da transação foi rejeitada.',
  risk_declined: 'O pedido foi reprovado pela análise de risco.',
}

export const DECLINE_REASON_FRAGMENTS: Record<DeclineReason, string> = {
  insufficient_funds: 'saldo insuficiente',
  signature_rejected: 'assinatura rejeitada',
  risk_declined: 'reprovado pela análise de risco',
}
