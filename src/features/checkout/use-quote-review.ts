import { useState } from 'react'
import type { Quote } from '@/contracts'
import { describeQuoteChanges, isSameTarget, needsReconfirmation } from './quote-diff'

export interface QuoteReview {
  /** O conteúdo da cotação mudou depois de o usuário vê-la: exige confirmação explícita. */
  pendingChange: boolean
  changes: string[]
  /** "Aceitar novos valores": a cotação atual passa a ser a vista. */
  accept: () => void
}

/**
 * Cotação "vista" pelo usuário (ARCHITECTURE.md §10): a primeira cotação de uma rede/carteira é aceita
 * em silêncio (foi uma escolha dele); depois, uma cotação da MESMA rede e carteira com `hash` diferente
 * (evento, vencimento, `QUOTE_STALE`) só vale depois de "Aceitar novos valores". Mudança só de `id`
 * troca a cotação em silêncio. Padrão "ajustar estado durante o render".
 */
export function useQuoteReview(quote: Quote | undefined): QuoteReview {
  const [seen, setSeen] = useState<Quote | null>(null)

  if (quote !== undefined && (seen === null || !isSameTarget(seen, quote))) setSeen(quote)

  const pendingChange =
    quote !== undefined &&
    seen !== null &&
    isSameTarget(seen, quote) &&
    needsReconfirmation(seen, quote)

  return {
    pendingChange,
    changes: pendingChange ? describeQuoteChanges(seen, quote) : [],
    accept: () => {
      if (quote !== undefined) setSeen(quote)
    },
  }
}
