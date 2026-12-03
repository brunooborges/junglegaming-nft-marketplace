import type { Network, QuoteRequest, WalletSelection } from '@/contracts'
import type { QuoteKeyParams } from '@/lib/query-keys'

export interface QuoteTarget {
  network?: Network | undefined
  wallet?: WalletSelection | undefined
}

export function quoteRequestBody(target: QuoteTarget): QuoteRequest {
  return {
    ...(target.network === undefined ? {} : { network: target.network }),
    ...(target.wallet === undefined ? {} : { wallet: target.wallet }),
  }
}

export function quoteKeyParams(cartVersion: number, target: QuoteTarget): QuoteKeyParams {
  const { wallet } = target
  if (wallet?.kind === 'oneOff') {
    const { network, address } = wallet.wallet
    return {
      cartVersion,
      network: target.network ?? network,
      walletId: null,
      walletKey: `oneoff:${network}:${address}`,
    }
  }
  return {
    cartVersion,
    network: target.network ?? null,
    walletId: wallet?.kind === 'saved' ? wallet.walletId : null,
  }
}
