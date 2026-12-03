import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { formatPrice } from '@/features/catalog'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { qk } from '@/lib/query-keys'
import { GUEST_ID, setupMockServer } from '@/mocks/test/server'
import { setViewport } from '@/test/viewport'
import { createFakeSession } from '@/test/fake-session'
import { authenticatedSession, gate, renderWithProviders } from '@/test/render-with-providers'
import { addCartItem, fetchQuote, updateCartItem } from './api'
import { CartPage } from './components/CartPage'

const kit = setupMockServer()
const { app, identity, server } = kit

const OPEN_001 = { nftId: 'nft_001', editionId: 'nft_001-open' } as const
const TOKEN_1OF10_006 = { nftId: 'nft_006', editionId: 'nft_006-1of10' } as const

function guestSession() {
  identity.asGuest(GUEST_ID)
  return createFakeSession({ guestId: GUEST_ID })
}

afterEach(() => {
  setViewport('mobile')
})

async function renderCart(session = guestSession()) {
  return renderWithProviders(<CartPage />, { session, path: '/cart' })
}

const totalText = () => screen.getByTestId('quote-total').textContent

describe('CartPage', () => {
  it('shows the empty state for an empty cart', async () => {
    await renderCart()

    expect(await screen.findByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Explorar NFTs' })).toBeVisible()
  })

  it('lists the lines and shows the summary exactly as the API quote (never computed locally)', async () => {
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 2 })
    const serverQuote = await fetchQuote({})

    await renderCart()

    const list = await screen.findByRole('list', { name: 'Itens do carrinho' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    await waitFor(() => {
      expect(totalText()).toBe(formatPrice(serverQuote.total))
    })
    expect(screen.getByText('Taxa estimada')).toBeVisible()
  })
})

describe('CartPage editing', () => {
  it('changes the quantity and the summary follows the new quote', async () => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await renderCart()
    await waitFor(() => {
      expect(totalText()).toBe('0.0842 ETH')
    })

    await user.click(await screen.findByRole('button', { name: /Aumentar quantidade de/ }))

    await waitFor(() => {
      expect(totalText()).toBe('0.1642 ETH')
    })
    expect(await fetchQuote({}).then((quote) => quote.total)).toBe('0.1642')
  })

  it('locks every control while one change is in flight, with no "wait" error left behind', async () => {
    const user = userEvent.setup()
    const hold = gate()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await addCartItem({ ...TOKEN_1OF10_006, quantity: 1 })
    await renderCart()
    const pluses = await screen.findAllByRole('button', { name: /Aumentar quantidade de/ })
    expect(pluses).toHaveLength(2)
    const [first, second] = pluses
    server.use(
      http.patch(
        '*/api/cart/items/:itemId',
        async ({ params }) => {
          await hold.opened
          const quantity = 2
          return HttpResponse.json(await updateCartItem(String(params.itemId), quantity))
        },
        { once: true },
      ),
    )

    if (first === undefined || second === undefined) throw new Error('two lines expected')
    await user.click(first)

    await waitFor(() => {
      expect(second).toBeDisabled()
    })
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
    hold.release()
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Aumentar quantidade de/ })[1]).toBeEnabled()
    })
    expect(screen.queryByText(/Aguarde/)).toBeNull()
  })

  it('respects the stock of the edition: the plus button disables at the cap', async () => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...TOKEN_1OF10_006, quantity: 1 })
    await renderCart()

    const plus = await screen.findByRole('button', { name: /Aumentar quantidade de/ })
    await user.click(plus)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Aumentar quantidade de/ })).toBeDisabled()
    })
    expect(screen.getByRole('button', { name: /Diminuir quantidade de/ })).toBeEnabled()
  })

  it('shows the real limit inline when the server refuses the quantity', async () => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...TOKEN_1OF10_006, quantity: 1 })
    const { queryClient } = await renderCart()
    const plus = await screen.findByRole('button', { name: /Aumentar quantidade de/ })

    app.control.patchNft('nft_006', { editions: [{ id: 'nft_006-1of10', available: 1 }] })

    await user.click(plus)

    expect(await screen.findByText('Quantidade acima do disponível: o máximo é 1.')).toBeVisible()
    await waitFor(() => {
      expect(queryClient.isFetching({ queryKey: qk.cart(qk.owner.guest(GUEST_ID)) })).toBe(0)
    })
  })

  it('removes a line and falls back to the empty state', async () => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await renderCart()

    await user.click(await screen.findByRole('button', { name: /^Remover .* do carrinho$/ }))

    expect(await screen.findByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible()
  })
})

describe('CartPage coupon', () => {
  it('renders the apply button with ink text on the primary surface at every width', async () => {
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await renderCart()

    const apply = await screen.findByRole('button', { name: 'Aplicar' })
    expect(apply.className).toContain('text-primary-foreground')
    expect(apply.className).not.toContain('text-text-primary')
    expect(apply.className).not.toContain('text-white')
  })

  it('applies a coupon, shows the API discount and removes it again', async () => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 10 })
    await renderCart()
    await waitFor(() => {
      expect(totalText()).toBe('0.8042 ETH')
    })

    await user.type(screen.getByLabelText('Código promocional'), PUBLIC_FIXTURES.coupons.percent)
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    await waitFor(() => {
      expect(totalText()).toBe('0.7242 ETH')
    })
    expect(screen.getByText('(-) 0.08 ETH')).toBeVisible()
    expect(screen.getByText(/KURIO10/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Remover cupom' }))
    await waitFor(() => {
      expect(totalText()).toBe('0.8042 ETH')
    })
    expect(screen.getByLabelText('Código promocional')).toBeVisible()
  })

  it.each([
    [PUBLIC_FIXTURES.coupons.invalid, 'Cupom inválido. Confira o código e tente de novo.'],
    [PUBLIC_FIXTURES.coupons.expired, 'Este cupom expirou.'],
    [PUBLIC_FIXTURES.coupons.minSubtotal, 'Este cupom exige um subtotal mínimo de 1.00 ETH.'],
  ])('shows the server refusal of %s next to the field', async (code, message) => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await renderCart()
    const field = await screen.findByLabelText('Código promocional')

    await user.type(field, code)
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(message)
  })

  it('asks for a code instead of calling the server with an empty field', async () => {
    const user = userEvent.setup()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await renderCart()

    await user.click(await screen.findByRole('button', { name: 'Aplicar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Digite o código promocional.')
  })
})

describe('CartPage network rules', () => {
  it('blocks the checkout and explains it when the cart mixes networks', async () => {
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await addCartItem({ nftId: 'nft_003', editionId: 'nft_003-open', quantity: 1 })
    await renderCart()

    expect(await screen.findByText(/mistura NFTs de redes diferentes/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Conectar e finalizar' })).toBeDisabled()
  })

  it('offers the link to the checkout when the cart can proceed', async () => {
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    await renderCart()

    const link = await screen.findByRole('link', { name: 'Conectar e finalizar' })
    expect(link).toHaveAttribute('href', '/checkout')
  })
})

describe('CartPage live changes', () => {
  it('announces a price change inline and refetches the quote', async () => {
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    const { queryClient } = await renderCart()
    await waitFor(() => {
      expect(totalText()).toBe('0.0842 ETH')
    })

    app.control.patchNft('nft_001', { editions: [{ id: 'nft_001-open', price: '0.1' }] })
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: qk.cart(qk.owner.guest(GUEST_ID)) })
    })

    const status = await screen.findByTestId('cart-notices')
    await waitFor(() => {
      expect(status).toHaveTextContent('mudou de 0.08 ETH para 0.10 ETH')
    })
    expect(status).toHaveAttribute('aria-live', 'polite')
    await waitFor(() => {
      expect(totalText()).toBe('0.1042 ETH')
    })
    expect(screen.getByText('Preço alterado: de 0.08 ETH para 0.10 ETH.')).toBeVisible()
  })

  it('shows the lock of a line that belongs to a pending order', async () => {
    const session = authenticatedSession(kit, 'b')

    app.db.transaction((draft) => {
      for (const cart of Object.values(draft.carts)) {
        for (const item of cart.items) item.lockedByOrderId = 'ord_pending'
      }
    })
    await renderCart(session)

    expect(await screen.findByText(/Em processamento/)).toBeVisible()
    expect(screen.getByRole('button', { name: /^Remover .* do carrinho$/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Aumentar quantidade de/ })).toBeDisabled()
  })
})

describe('CartPage desktop layout', () => {
  it('says the line total is unavailable as text until the quote arrives', async () => {
    setViewport('desktop')
    const hold = gate()
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 1 })
    server.use(
      http.post(
        '*/api/quotes',
        async () => {
          await hold.opened
          return HttpResponse.json(await fetchQuote({}))
        },
        { once: true },
      ),
    )

    await renderCart()

    const note = await screen.findByText('Total da linha indisponível')
    expect(note).not.toHaveAttribute('aria-label')
    expect(note).toHaveClass('sr-only')
    hold.release()
    await waitFor(() => {
      expect(screen.getAllByText('0.0842 ETH').length).toBeGreaterThan(0)
    })
  })

  it('renders the column header and the line total from the quote', async () => {
    setViewport('desktop')
    guestSession()
    await addCartItem({ ...OPEN_001, quantity: 2 })
    await renderCart()

    expect(await screen.findByRole('heading', { name: 'Resumo da carteira' })).toBeVisible()
    await waitFor(() => {
      expect(screen.getAllByText('0.16 ETH').length).toBeGreaterThan(0)
    })
    expect(screen.getByRole('navigation', { name: 'Você está em' })).toBeVisible()
  })
})
