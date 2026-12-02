import type { Network, QuoteRequest, WalletSelection } from '@/contracts'
import type { QuoteKeyParams } from '@/lib/query-keys'

/**
 * O que a cotação leva além do carrinho: rede e carteira (QUOTE-1). A página do carrinho cota sem
 * nenhum dos dois; o checkout informa a carteira escolhida (salva ou avulsa).
 */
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

/** Chave da cotação (ARCHITECTURE.md §6): muda com a versão do carrinho, a rede e a carteira. */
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
