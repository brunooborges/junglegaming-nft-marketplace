import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { ORD_A_TX_HASH } from '@/mocks/seed/constants'
import { setupMockServer } from '@/mocks/test/server'
import { orderBody, place, prepare } from '@/mocks/test/orders-kit'
import { setViewport } from '@/test/viewport'
import { authenticatedSession, renderWithProviders } from '@/test/render-with-providers'
import { fetchOrder } from './api'
import { OrderPage } from './components/OrderPage'

const kit = setupMockServer()
const { app, identity, server } = kit

afterEach(() => {
  setViewport('mobile')
})

async function renderOrder(orderId: string, user: 'a' | 'b' = 'a') {
  const session = authenticatedSession(kit, user)
  return renderWithProviders(<OrderPage orderId={orderId} />, {
    session,
    path: `/orders/${orderId}`,
  })
}

/** Cria um pedido pendente de verdade pelo `POST /orders` do mock (usuária A, carteira principal). */
async function pendingOrder(): Promise<string> {
  identity.loginAs('a')
  const setup = await prepare()
  const order = await place(orderBody(setup))
  expect(order.status).toBe('pending')
  return order.id
}

describe('OrderPage', () => {
  it('shows the receipt of a confirmed order from its snapshot (mobile page)', async () => {
    await renderOrder('ord_a_0001')

    expect(
      await screen.findByRole('heading', { name: 'Seus NFTs agora estão na sua carteira' }),
    ).toBeVisible()
    expect(screen.getByTestId('tx-hash')).toHaveTextContent(ORD_A_TX_HASH)
    expect(screen.getByText('MetaMask')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Continuar explorando' })).toBeVisible()
    // Sem rota de explorador: o hash é texto, nunca um link quebrado.
    expect(screen.queryByRole('link', { name: /Etherscan|explorador/i })).toBeNull()
  })

  it('renders the receipt as a dialog over the page on desktop', async () => {
    setViewport('desktop')
    await renderOrder('ord_a_0001')

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Seus NFTs agora estão na sua carteira')
    expect(dialog).toHaveTextContent('Detalhes da transação')
  })

  it('does not change the receipt when the catalog price changes after the purchase', async () => {
    identity.loginAs('a')
    const before = await fetchOrder('ord_a_0001')
    const first = before.items[0]
    expect(first).toBeDefined()
    if (first === undefined) return

    app.control.patchNft(first.nftId, { editions: [{ id: first.editionId, price: '9.9' }] })
    await renderOrder('ord_a_0001')

    const hash = await screen.findByTestId('tx-hash')
    expect(hash).toHaveTextContent(ORD_A_TX_HASH)
    expect(screen.queryByText('9.90 ETH')).toBeNull()
  })

  it('shows the pending status and NO receipt for a pending order', async () => {
    const id = await pendingOrder()
    await renderOrder(id)

    expect(await screen.findByRole('heading', { name: 'Aguardando confirmação' })).toBeVisible()
    expect(screen.queryByText('Seus NFTs agora estão na sua carteira')).toBeNull()
    expect(screen.queryByTestId('tx-hash')).toBeNull()
    expect(screen.getByText(/consultando o pedido a cada 3 segundos/)).toBeVisible()
  })

  it('polls every 3 s while realtime is down and shows the receipt once the order confirms', async () => {
    const id = await pendingOrder()
    await renderOrder(id)
    await screen.findByRole('heading', { name: 'Aguardando confirmação' })

    app.control.settleOrder(id, { status: 'confirmed' })

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Seus NFTs agora estão na sua carteira' },
        { timeout: 6000 },
      ),
    ).toBeVisible()
  }, 10_000)

  it('shows the reason and the way back to the preserved cart when the order is declined', async () => {
    const id = await pendingOrder()
    app.control.settleOrder(id, { status: 'declined', declineReason: 'insufficient_funds' })
    await renderOrder(id)

    expect(await screen.findByRole('heading', { name: 'Pedido recusado' })).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Saldo insuficiente na carteira.')
    expect(screen.getByRole('link', { name: 'Voltar ao carrinho' })).toHaveAttribute(
      'href',
      '/cart',
    )
    expect(screen.queryByTestId('tx-hash')).toBeNull()
  })

  it('does not show the order of another user (403) and does not leak data', async () => {
    await renderOrder('ord_a_0001', 'b')

    expect(
      await screen.findByRole('heading', { name: 'Você não tem permissão para ver este pedido' }),
    ).toBeVisible()
    expect(screen.queryByTestId('tx-hash')).toBeNull()
    expect(document.body).not.toHaveTextContent(ORD_A_TX_HASH)
  })

  it('renders the not-found page for an order that does not exist', async () => {
    await renderOrder('ord_inexistente')

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })

  it('offers a retry when the order fails to load', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('*/api/orders/:orderId', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL_ERROR', message: 'x', status: 500, requestId: 'r' } },
          { status: 500 },
        ),
      ),
    )
    await renderOrder('ord_a_0001')

    expect(await screen.findByText('Não foi possível carregar o pedido')).toBeVisible()
    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => {
      expect(screen.getByTestId('tx-hash')).toBeVisible()
    })
  })
})
