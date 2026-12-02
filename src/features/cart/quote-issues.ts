import type { Quote, QuoteIssue } from '@/contracts'

/** Texto pt-BR de uma pendência da cotação, decidido pelo `code` (e `target` em `CHAIN_MISMATCH`). */
export function describeQuoteIssue(issue: QuoteIssue): string {
  switch (issue.code) {
    case 'CHAIN_MISMATCH':
      if (issue.target === 'wallet') {
        return 'A rede da carteira escolhida é diferente da rede dos NFTs. Escolha uma carteira da mesma rede.'
      }
      if (issue.target === 'line') return 'Este item é de uma rede diferente da rede do pagamento.'
      return 'Seu carrinho mistura NFTs de redes diferentes. Remova os itens de uma das redes para continuar.'
    case 'EMPTY_CART':
      return 'Seu carrinho está vazio.'
    case 'WALLET_REQUIRED':
      return 'Escolha uma carteira para continuar.'
    case 'COUPON_EXPIRED':
      return 'O cupom expirou.'
    case 'COUPON_MIN_SUBTOTAL':
      return 'O subtotal não atinge o mínimo do cupom.'
    case 'PRICE_CHANGED':
      return 'O preço deste item mudou.'
    case 'OUT_OF_STOCK':
      return 'Este item esgotou.'
    case 'QUANTITY_EXCEEDS_AVAILABLE':
      return 'A quantidade está acima do estoque disponível.'
    case 'EDITION_UNAVAILABLE':
      return 'Esta edição não está disponível.'
  }
}

/** Pendências bloqueantes da cotação: as do nível da cotação e as de cada linha. */
export function blockingIssues(quote: Quote): QuoteIssue[] {
  return [...quote.issues, ...quote.lines.flatMap((line) => line.issues)].filter(
    (issue) => issue.severity === 'blocking',
  )
}

/**
 * O carrinho pode seguir para o checkout: há linhas e nada bloqueia. `WALLET_REQUIRED` é `info` e
 * não conta (a carteira é escolhida no checkout); `isPurchasable` só vale com carteira.
 */
export function canProceed(quote: Quote | undefined): boolean {
  return quote !== undefined && quote.lines.length > 0 && blockingIssues(quote).length === 0
}
