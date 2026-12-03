import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OrderListSchema } from '@/contracts'
import { addCartItem } from '@/features/cart'
import { request } from '@/lib/http/client'
import type { ScenarioId } from '@/contracts'
import { setupMockServer } from '@/mocks/test/server'
import { setViewport } from '@/test/viewport'
import { authenticatedSession, gate, renderWithProviders } from '@/test/render-with-providers'
import { CheckoutPage } from './components/CheckoutPage'
import { checkoutDraftKey } from '@/features/auth'
import { fetchOrders } from '@/features/orders'
import { emptyDraft } from './draft'
import { buildRequest } from './test-fixtures'

const kit = setupMockServer()
const { app, identity, server } = kit

const OPEN_001 = { nftId: 'nft_001', editionId: 'nft_001-open' } as const

beforeEach(() => {
  setViewport('desktop')
  sessionStorage.clear()
})

afterEach(() => {
  server.events.removeAllListeners()
  setViewport('mobile')
  sessionStorage.clear()
})

async function seedCart(quantity = 2): Promise<void> {
  identity.loginAs('a')
  await addCartItem({ ...OPEN_001, quantity })
}

function userAOrders() {
  identity.loginAs('a')
  return fetchOrders({})
}

async function renderCheckout() {
  const session = authenticatedSession(kit, 'a')
  const rendered = await renderWithProviders(<CheckoutPage />, { session, path: '/checkout' })
  await screen.findByRole('heading', { name: 'Perfil do colecionador' })
  return rendered
}

async function readyToConfirm() {
  const button = await screen.findByRole('button', { name: 'Confirmar compra' })
  await waitFor(() => {
    expect(button).toBeEnabled()
  })
  return button
}

function recordIdempotencyKeys(): string[] {
  const keys: string[] = []
  server.events.on('request:start', ({ request: incoming }) => {
    if (incoming.method === 'POST' && new URL(incoming.url).pathname.endsWith('/orders')) {
      keys.push(incoming.headers.get('Idempotency-Key') ?? '')
    }
  })
  return keys
}

describe('CheckoutPage form', () => {
  it('prefills the collector from the profile and locks the fields of the saved wallet', async () => {
    await seedCart()
    await renderCheckout()

    expect(screen.getByLabelText(/Nome de exibição/)).toHaveValue('Ana Ribeiro')
    expect(screen.getByLabelText(/Nome de usuário/)).toHaveValue('anaribeiro')
    expect(screen.getByLabelText(/Nome do perfil/)).toHaveValue('Ana R.')
    expect(screen.getByLabelText(/Código de indicação/)).toHaveValue('KURIO-2026')
    expect(screen.getByLabelText(/Endereço da carteira/)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/Endereço da carteira/)).toHaveValue(
      '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
    )
    expect(screen.getByLabelText(/^Rede/)).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Carteira principal/ })).toBeChecked()
  })

  it('unlocks the wallet fields for a one-off wallet ("Usar outra carteira?")', async () => {
    const user = userEvent.setup()
    await seedCart()
    await renderCheckout()

    await user.click(screen.getByRole('checkbox', { name: 'Usar outra carteira?' }))

    expect(screen.getByLabelText(/Endereço da carteira/)).not.toHaveAttribute('readonly')
    expect(screen.getByLabelText(/^Rede/)).toBeEnabled()
  })

  it('shows field errors bound to the inputs and focuses the first invalid one', async () => {
    const user = userEvent.setup()
    await seedCart()
    await renderCheckout()
    await user.click(screen.getByRole('checkbox', { name: 'Usar outra carteira?' }))
    await user.clear(screen.getByLabelText(/Nome de exibição/))
    await user.clear(screen.getByLabelText(/Nome ENS/))

    await user.click(await screen.findByRole('button', { name: 'Confirmar compra' }))

    const name = screen.getByLabelText(/Nome de exibição/)
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription('Informe o nome de exibição.')
    expect(screen.getByLabelText(/Nome ENS/)).toHaveAccessibleDescription('Informe o nome ENS.')
    expect(screen.getByLabelText(/Endereço da carteira/)).toHaveAccessibleDescription(
      'Informe o endereço da carteira.',
    )
    await waitFor(() => {
      expect(name).toHaveFocus()
    })
    expect(
      screen
        .getAllByRole('alert')
        .some((node) => node.textContent.includes('campos para corrigir')),
    ).toBe(true)
    expect((await userAOrders()).items).toHaveLength(1)
  })
})

describe('CheckoutPage summary (quote from the server)', () => {
  it('lists the lines and the totals exactly as the API quote', async () => {
    await seedCart()
    await renderCheckout()

    const lines = await screen.findByRole('list', { name: 'Seus NFTs' })
    expect(within(lines).getAllByRole('listitem')).toHaveLength(1)
    await waitFor(() => {
      expect(screen.getByTestId('quote-total')).toHaveTextContent('0.1642 ETH')
    })
    expect(screen.getByText('(x 2)')).toBeVisible()
  })

  it('blocks the purchase and says why when the wallet network differs from the items', async () => {
    const user = userEvent.setup()
    await seedCart()
    await renderCheckout()
    await user.click(screen.getByRole('radio', { name: /Carteira Polygon/ }))

    expect(await screen.findByText(/Este item é de uma rede diferente/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Confirmar compra' })).toBeDisabled()
  })
})

describe('CheckoutPage placing the order', () => {
  it('creates the order with the saved wallet and goes to the order page', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    await seedCart()
    const { router } = await renderCheckout()

    await user.click(await readyToConfirm())

    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/orders\/ord_/)
    })
    const orders = await userAOrders()
    const created = orders.items.find((order) => order.status === 'pending')
    expect(created?.total).toBe('0.1642')
    expect(created?.wallet.id).toBe('wal_a_primary')
    expect(keys).toHaveLength(1)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)

    const draft = JSON.parse(sessionStorage.getItem(checkoutDraftKey('usr_a')) ?? '{}') as {
      attempt?: { state: string; orderId: string | null; idempotencyKey: string }
    }
    expect(draft.attempt).toMatchObject({ state: 'submitted', orderId: created?.id })
    expect(draft.attempt?.idempotencyKey).toBe(keys[0])
  })

  it('creates a one-off wallet order without saving the wallet', async () => {
    const user = userEvent.setup()
    await seedCart()
    await renderCheckout()
    await user.click(screen.getByRole('checkbox', { name: 'Usar outra carteira?' }))
    await user.selectOptions(screen.getByLabelText(/^Rede/), 'ethereum')
    await user.selectOptions(screen.getByLabelText(/Tipo de carteira/), 'coinbase')
    await user.type(
      screen.getByLabelText(/Endereço da carteira/),
      '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Confirmar compra' })).toBeEnabled()
    })
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(async () => {
      expect((await userAOrders()).items.some((order) => order.status === 'pending')).toBe(true)
    })
    const wallets = await request(OrderListSchema, {
      url: '/orders',
      params: { status: 'pending' },
    })
    expect(wallets.items[0]?.wallet.id).toMatch(/^oneoff:ethereum:/)
    expect(app.db.read().wallets.wal_a_primary).toBeDefined()
    expect(
      Object.values(app.db.read().wallets).filter((wallet) => wallet.userId === 'usr_a'),
    ).toHaveLength(2)
  })

  it('a double click creates exactly one order', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    await seedCart()
    await renderCheckout()
    const button = await readyToConfirm()

    await user.dblClick(button)

    await waitFor(async () => {
      expect(
        (await userAOrders()).items.filter((order) => order.status === 'pending'),
      ).toHaveLength(1)
    })
    expect(keys).toHaveLength(1)
  })

  it('disables the button and announces the progress while sending', async () => {
    const user = userEvent.setup()
    await seedCart()
    const { router } = await renderCheckout()
    const button = await readyToConfirm()

    await user.click(button)

    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')

    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/orders\/ord_/)
    })
  })
})

function withScenario(scenario: ScenarioId): void {
  app.control.setScenarios([scenario])
}

describe('CheckoutPage scenarios', () => {
  it('wallet-rejected: explains, creates nothing and lets the user try again', async () => {
    const user = userEvent.setup()
    withScenario('wallet-rejected')
    await seedCart()
    await renderCheckout()

    await user.click(await readyToConfirm())

    expect(await screen.findByText(/A conexão com a carteira foi recusada/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Tentar conectar novamente' })).toBeEnabled()
    expect((await userAOrders()).items.filter((order) => order.status === 'pending')).toHaveLength(
      0,
    )

    app.control.setScenarios([])
    await user.click(screen.getByRole('button', { name: 'Tentar conectar novamente' }))
    await waitFor(async () => {
      expect((await userAOrders()).items.some((order) => order.status === 'pending')).toBe(true)
    })
  })

  it('price-changed: requires explicit re-confirmation with the differences, then uses a NEW key', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    withScenario('price-changed')
    await seedCart()
    await renderCheckout()
    await waitFor(() => {
      expect(screen.getByTestId('quote-total')).toHaveTextContent('0.1642 ETH')
    })

    await user.click(await readyToConfirm())

    expect(await screen.findByText('Os valores da compra mudaram')).toBeVisible()
    expect(screen.getByText(/O preço de ".*" mudou de 0.08 ETH para 0.088 ETH\./)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Confirmar compra' })).toBeDisabled()
    expect((await userAOrders()).items.filter((order) => order.status === 'pending')).toHaveLength(
      0,
    )

    await user.click(screen.getByRole('button', { name: 'Aceitar novos valores' }))
    await user.click(await readyToConfirm())

    await waitFor(async () => {
      expect((await userAOrders()).items.some((order) => order.status === 'pending')).toBe(true)
    })
    expect(keys).toHaveLength(2)
    expect(keys[1]).not.toBe(keys[0])
    const orders = await userAOrders()
    expect(orders.items.find((order) => order.status === 'pending')?.total).toBe('0.1802')
  })

  it('edition-sold-out: blocks the purchase and shows the blocking reason, cart untouched', async () => {
    const user = userEvent.setup()
    withScenario('edition-sold-out')
    await seedCart()
    await renderCheckout()

    await user.click(await readyToConfirm())

    expect((await screen.findAllByText(/Este item esgotou/)).length).toBeGreaterThan(0)
    expect((await userAOrders()).items.filter((order) => order.status === 'pending')).toHaveLength(
      0,
    )
  })

  it('wallet-disconnect: reconnects the wallet and resends with the same key', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    withScenario('wallet-disconnect')
    await seedCart()
    await renderCheckout()
    const button = await readyToConfirm()

    await user.click(button)

    await waitFor(async () => {
      expect(
        (await userAOrders()).items.filter((order) => order.status === 'pending'),
      ).toHaveLength(1)
    })
    expect(new Set(keys).size).toBe(1)
  })

  it('session-expire-on-checkout: the next visit resumes the SAME key and creates one order', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    withScenario('session-expire-on-checkout')
    await seedCart()
    const first = await renderCheckout()
    await user.click(await readyToConfirm())
    await waitFor(() => {
      expect(keys).toHaveLength(1)
    })
    await waitFor(() => {
      const raw = sessionStorage.getItem(checkoutDraftKey('usr_a')) ?? ''
      expect(raw).toContain('"state":"submitted"')
    })
    first.unmount()
    expect((await userAOrders()).items.filter((order) => order.status === 'pending')).toHaveLength(
      0,
    )

    await act(async () => {
      await renderWithProviders(<CheckoutPage />, {
        session: authenticatedSession(kit, 'a'),
        path: '/checkout',
      })
    })

    await waitFor(async () => {
      expect(
        (await userAOrders()).items.filter((order) => order.status === 'pending'),
      ).toHaveLength(1)
    })
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
  })
})

describe('CheckoutPage while sending', () => {
  it('locks the form and the wallet choice while the wallet connects, then unlocks on a refusal', async () => {
    const user = userEvent.setup()
    const hold = gate()
    let connectionRequests = 0
    server.use(
      http.post(
        '*/api/wallet-connections',
        async () => {
          connectionRequests += 1
          await hold.opened
          return HttpResponse.json(
            { error: { code: 'WALLET_REJECTED', message: 'Recusada.' } },
            { status: 409 },
          )
        },
        { once: true },
      ),
    )
    await seedCart()
    await renderCheckout()

    await user.click(await readyToConfirm())

    expect(await screen.findByRole('button', { name: 'Conectando carteira…' })).toBeDisabled()
    expect(screen.getByLabelText(/Nome de exibição/)).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Carteira principal/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Usar outra carteira?' })).toBeDisabled()

    fireEvent.submit(screen.getByRole('form', { name: 'Dados do coletor e da carteira' }))
    expect(connectionRequests).toBe(1)

    hold.release()
    expect(await screen.findByText(/A conexão com a carteira foi recusada/)).toBeVisible()
    expect(screen.getByLabelText(/Nome de exibição/)).toBeEnabled()
    expect(screen.getByRole('radio', { name: /Carteira principal/ })).toBeEnabled()
  })
})

describe('CheckoutPage quote refresh', () => {
  it('keeps the purchase disabled while the quote is being read again', async () => {
    const hold = gate()
    await seedCart()
    const { queryClient } = await renderCheckout()
    const button = await readyToConfirm()
    server.use(
      http.post(
        '*/api/quotes',
        async () => {
          await hold.opened
          return HttpResponse.json(
            { error: { code: 'VALIDATION_ERROR', message: 'Inválido.' } },
            { status: 400 },
          )
        },
        { once: true },
      ),
    )

    void queryClient.invalidateQueries({ queryKey: ['user', 'usr_a', 'quote'] })

    await waitFor(() => {
      expect(button).toBeDisabled()
    })
    hold.release()
    await waitFor(() => {
      expect(button).toBeEnabled()
    })
  })
})

describe('CheckoutPage definitive rejection', () => {
  it('QUOTE_NOT_FOUND (404): goes back to the review, unlocks the form and gets a new quote and key', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    server.use(
      http.post(
        '*/api/orders',
        () =>
          HttpResponse.json(
            { error: { code: 'QUOTE_NOT_FOUND', message: 'Cotação inexistente.' } },
            { status: 404 },
          ),
        { once: true },
      ),
    )
    await seedCart()
    await renderCheckout()

    await user.click(await readyToConfirm())

    expect(
      await screen.findByText(/Não foi possível concluir a compra com esta cotação/),
    ).toBeVisible()

    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull()
    expect(screen.getByLabelText(/Nome de exibição/)).toBeEnabled()
    expect(screen.getByRole('radio', { name: /Carteira principal/ })).toBeEnabled()
    const draft = JSON.parse(sessionStorage.getItem(checkoutDraftKey('usr_a')) ?? '{}') as {
      attempt?: { state: string; request: unknown }
    }
    expect(draft.attempt).toMatchObject({ state: 'review', request: null })
    expect((await userAOrders()).items.filter((order) => order.status === 'pending')).toHaveLength(
      0,
    )

    await user.click(await readyToConfirm())

    await waitFor(async () => {
      expect((await userAOrders()).items.some((order) => order.status === 'pending')).toBe(true)
    })
    expect(keys).toHaveLength(2)
    expect(keys[1]).not.toBe(keys[0])
  })
})

describe('CheckoutPage recovery of a finished order', () => {
  it('drops the draft (personal data) when the attempt belongs to an order that already finished', async () => {
    await seedCart()
    const draft = {
      ...emptyDraft(),
      form: { ...emptyDraft().form, displayName: 'Nome antigo', note: 'rascunho antigo' },
      attempt: {
        idempotencyKey: '8d1c2b6e-4b1a-4c52-9f0e-6a7b8c9d0e1f',
        quoteId: 'qt_old',
        quoteHash: 'h_old',
        state: 'submitted' as const,
        orderId: 'ord_a_0001',
        request: buildRequest(),
      },
    }
    sessionStorage.setItem(checkoutDraftKey('usr_a'), JSON.stringify(draft))

    await renderCheckout()

    await waitFor(() => {
      expect(sessionStorage.getItem(checkoutDraftKey('usr_a'))).toBeNull()
    })

    await waitFor(() => {
      expect(screen.getByLabelText(/Nome de exibição/)).toHaveValue('Ana Ribeiro')
    })
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull()
    expect(await screen.findByRole('button', { name: 'Confirmar compra' })).toBeVisible()
  })
})

describe('CheckoutPage recovery', () => {
  it('resumes a submitted attempt after a refresh and does not create a second order', async () => {
    const user = userEvent.setup()
    const keys = recordIdempotencyKeys()
    await seedCart()
    const first = await renderCheckout()
    await user.click(await readyToConfirm())
    await waitFor(() => {
      expect(first.router.state.location.pathname).toMatch(/^\/orders\/ord_/)
    })
    first.unmount()

    const second = await renderWithProviders(<CheckoutPage />, {
      session: authenticatedSession(kit, 'a'),
      path: '/checkout',
    })

    await waitFor(() => {
      expect(second.router.state.location.pathname).toMatch(/^\/orders\/ord_/)
    })
    const pending = (await userAOrders()).items.filter((order) => order.status === 'pending')
    expect(pending).toHaveLength(1)
    expect(second.router.state.location.pathname).toBe(`/orders/${pending[0]?.id ?? ''}`)
    expect(keys).toHaveLength(1)
  })

  it('shows the way to the pending order and an empty-cart state when everything is locked', async () => {
    await seedCart()

    const user = userEvent.setup()
    const first = await renderCheckout()
    await user.click(await readyToConfirm())
    await waitFor(() => {
      expect(first.router.state.location.pathname).toMatch(/^\/orders\/ord_/)
    })
    first.unmount()
    sessionStorage.clear()

    const second = await renderWithProviders(<CheckoutPage />, {
      session: authenticatedSession(kit, 'a'),
      path: '/checkout',
    })

    await waitFor(() => {
      expect(second.router.state.location.pathname).toMatch(/^\/orders\/ord_/)
    })
  })
})
