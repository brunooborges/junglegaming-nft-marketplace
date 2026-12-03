import { useState } from 'react'
import type { Quote } from '@/contracts'
import { describeQuoteChanges, isSameTarget, needsReconfirmation } from './quote-diff'

export interface QuoteReview {
  pendingChange: boolean
  changes: string[]

  accept: () => void
}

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
