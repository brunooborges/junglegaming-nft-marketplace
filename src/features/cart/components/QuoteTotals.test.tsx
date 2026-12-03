import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Quote } from '@/contracts'
import { QuoteTotals } from './QuoteTotals'

const quote = {
  subtotal: '0.16',
  discount: '0',
  networkFee: '0.0042',
  total: '0.1642',
} as Quote

describe('QuoteTotals', () => {
  it('keeps the description list valid: only dt/dd inside the groups, the fee note inside its dd', () => {
    const { container } = render(<QuoteTotals quote={quote} />)

    const list = container.querySelector('dl')
    expect(list).not.toBeNull()
    for (const child of Array.from(list?.children ?? [])) {
      expect(child.tagName).toBe('DIV')
      expect(Array.from(child.children).map((node) => node.tagName)).toEqual(['DT', 'DD'])
    }
    const fee = screen.getByText('Taxa de rede').nextElementSibling
    expect(fee).toHaveTextContent('0.0042 ETH')
    expect(fee).toHaveTextContent('Taxa estimada')
  })

  it('shows dashes while there is no quote', () => {
    render(<QuoteTotals quote={undefined} />)

    expect(screen.getByTestId('quote-total')).toHaveTextContent('—')
  })
})
