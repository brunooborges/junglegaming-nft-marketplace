import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import { CartSchema, type Cart } from '@/contracts'
import { request } from '@/lib/http/client'
import { qk } from '@/lib/query-keys'
import { GUEST_ID, setupMockServer } from '@/mocks/test/server'
import { createFakeSession } from '@/test/fake-session'
import { authenticatedSession, gate, renderWithProviders } from '@/test/render-with-providers'
import { cartQueryOptions, useAddToCart, type AddToCartInput } from './index'
import { addCartItem } from './api'
import { useCartActions, type ActionResult } from './use-cart-actions'

const kit = setupMockServer()
const { app, server, identity } = kit

const DEFAULT_INPUT: AddToCartInput = {
  nftId: 'nft_001',
  editionId: 'nft_001-1of10',
  quantity: 2,
  nftName: 'Emerald Ape #042',
  editionLabel: '1/10',
}

function Probe({ input = DEFAULT_INPUT }: { input?: AddToCartInput }) {
  const { addToCart, isPending } = useAddToCart()
  return (
    <button
      type="button"
      aria-busy={isPending}
      onClick={() => {
        void addToCart(input)
      }}
    >
      Adicionar
    </button>
  )
}

const serverCart = () => request(CartSchema, { url: '/cart' })

function guestSession() {
  identity.asGuest(GUEST_ID)
  return createFakeSession({ guestId: GUEST_ID })
}

describe('useAddToCart', () => {
  it('adds to the guest cart through the real API and stores it under the guest owner key', async () => {
    const user = userEvent.setup()
    const { queryClient } = await renderWithProviders(<Probe />, { session: guestSession() })

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))

    await waitFor(() => {
      expect(queryClient.getQueryData(qk.cart(qk.owner.guest(GUEST_ID)))).toBeDefined()
    })
    const cached = queryClient.getQueryData<Cart>(qk.cart(qk.owner.guest(GUEST_ID)))
    expect(cached?.owner).toEqual({ type: 'guest', id: GUEST_ID })
    expect(cached?.items).toMatchObject([
      { nftId: 'nft_001', editionId: 'nft_001-1of10', quantity: 2 },
    ])
    expect(await serverCart()).toEqual(cached)
  })

  it('adds to the user cart when authenticated', async () => {
    const user = userEvent.setup()
    const session = authenticatedSession(kit, 'a')
    const { queryClient } = await renderWithProviders(<Probe />, { session })

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))

    await waitFor(() => {
      expect(queryClient.getQueryData(qk.cart(qk.owner.user('usr_a')))).toBeDefined()
    })
    const cached = queryClient.getQueryData<Cart>(qk.cart(qk.owner.user('usr_a')))
    expect(cached?.owner).toEqual({ type: 'user', id: 'usr_a' })
    expect(cached?.items.some((item) => item.editionId === 'nft_001-1of10')).toBe(true)
  })

  it('announces what was added (no silent success)', async () => {
    const user = userEvent.setup()
    await renderWithProviders(<Probe />, { session: guestSession() })

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))

    expect(
      await screen.findByText('Adicionado ao carrinho: Emerald Ape #042, edição 1/10 × 2.'),
    ).toBeInTheDocument()
  })

  it('sums with the quantity already in the cart', async () => {
    const user = userEvent.setup()
    const { queryClient } = await renderWithProviders(<Probe />, { session: guestSession() })
    const button = screen.getByRole('button', { name: 'Adicionar' })

    await user.click(button)
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })
    await user.click(button)
    await waitFor(() => {
      expect(
        queryClient.getQueryData<Cart>(qk.cart(qk.owner.guest(GUEST_ID)))?.items[0]?.quantity,
      ).toBe(4)
    })
  })

  it('explains a quantity over the stock and leaves the cart alone', async () => {
    const user = userEvent.setup()
    const { queryClient } = await renderWithProviders(
      <Probe
        input={{
          nftId: 'nft_006',
          editionId: 'nft_006-1of10',
          quantity: 5,
          nftName: 'Estoque curto',
          editionLabel: '1/10',
        }}
      />,
      { session: guestSession() },
    )

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))

    expect(await screen.findByText(/o máximo para esta edição é 2/i)).toBeInTheDocument()
    expect(queryClient.getQueryData(qk.cart(qk.owner.guest(GUEST_ID)))).toBeUndefined()
    expect((await serverCart()).items).toEqual([])
    expect(screen.queryByText(/Adicionado ao carrinho/)).not.toBeInTheDocument()
  })

  it('refreshes the NFT detail after a stock conflict, so the stepper cap catches up', async () => {
    const user = userEvent.setup()
    const { queryClient } = await renderWithProviders(
      <Probe
        input={{
          nftId: 'nft_006',
          editionId: 'nft_006-1of10',
          quantity: 5,
          nftName: 'Estoque curto',
          editionLabel: '1/10',
        }}
      />,
      { session: guestSession() },
    )
    queryClient.setQueryData(qk.nft.detail('nft_006'), { stale: true })

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    await screen.findByText(/o máximo para esta edição/i)

    expect(queryClient.getQueryState(qk.nft.detail('nft_006'))?.isInvalidated).toBe(true)
  })

  it('says the edition sold out when the server reports it', async () => {
    const user = userEvent.setup()
    await renderWithProviders(
      <Probe
        input={{
          nftId: 'nft_002',
          editionId: 'nft_002-1of1',
          quantity: 1,
          nftName: 'Esgotada',
          editionLabel: '1/1',
        }}
      />,
      { session: guestSession() },
    )

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))

    expect(await screen.findByText('Esta edição esgotou.')).toBeInTheDocument()
  })

  it('reports a network failure with the client message, not a fake success', async () => {
    const user = userEvent.setup()
    app.control.setScenarios(['offline'])
    await renderWithProviders(<Probe />, { session: guestSession() })

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))

    expect(await screen.findByText(/Não foi possível conectar ao servidor/)).toBeInTheDocument()
    expect(screen.queryByText(/Adicionado ao carrinho/)).not.toBeInTheDocument()
  })

  it('ignores a second click while the first request is in flight', async () => {
    const user = userEvent.setup()
    const hold = gate()
    let posts = 0
    const { queryClient } = await renderWithProviders(<Probe />, { session: guestSession() })
    server.use(
      http.post('*/api/cart/items', async () => {
        posts += 1
        await hold.opened
        return HttpResponse.json(await serverCartOnce())
      }),
    )
    const button = screen.getByRole('button', { name: 'Adicionar' })

    await user.click(button)
    expect(button).toHaveAttribute('aria-busy', 'true')
    await user.click(button)
    hold.release()

    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })
    expect(posts).toBe(1)
    expect(queryClient.getQueryData(qk.cart(qk.owner.guest(GUEST_ID)))).toBeDefined()
  })

  it('does not let a cart read that started before the add overwrite the new cart', async () => {
    const user = userEvent.setup()
    const hold = gate()
    const { queryClient } = await renderWithProviders(<Probe />, { session: guestSession() })
    const owner = qk.owner.guest(GUEST_ID)
    const before = await serverCart()
    server.use(
      http.get(
        '*/api/cart',
        async () => {
          await hold.opened
          return HttpResponse.json(before)
        },
        { once: true },
      ),
    )
    const read = queryClient.query(cartQueryOptions(owner)).catch(() => undefined)

    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    await waitFor(() => {
      expect(queryClient.getQueryData<Cart>(qk.cart(owner))?.items).toHaveLength(1)
    })
    hold.release()
    await read

    expect(queryClient.getQueryData<Cart>(qk.cart(owner))?.items).toHaveLength(1)
  })

  it('does not write the cart of an owner who left while the request was in flight', async () => {
    const user = userEvent.setup()
    const hold = gate()
    const session = guestSession()
    const { queryClient } = await renderWithProviders(<Probe />, { session })
    server.use(
      http.post('*/api/cart/items', async () => {
        await hold.opened
        return HttpResponse.json(await serverCartOnce())
      }),
    )
    const button = screen.getByRole('button', { name: 'Adicionar' })

    await user.click(button)
    act(() => {
      session.setState({
        status: 'authenticated',
        identity: { userId: 'usr_b', token: 'tok-b', expiresAt: '2099-01-01T00:00:00.000Z' },
      })
    })
    hold.release()
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })

    expect(queryClient.getQueryData(qk.cart(qk.owner.guest(GUEST_ID)))).toBeUndefined()
    expect(queryClient.getQueryData(qk.cart(qk.owner.user('usr_b')))).toBeUndefined()
    expect(screen.queryByText(/Adicionado ao carrinho/)).not.toBeInTheDocument()
  })
})

async function serverCartOnce(): Promise<Cart> {
  return serverCart()
}

describe('useCartActions', () => {
  function QuantityProbe({ itemId }: { itemId: string }) {
    const actions = useCartActions()
    return (
      <button
        type="button"
        onClick={() => {
          void actions.setQuantity(itemId, 2)
        }}
      >
        Mais um
      </button>
    )
  }

  it('flags a second action fired in the same tick as busy, so the screen shows no error for it', async () => {
    const user = userEvent.setup()
    identity.asGuest(GUEST_ID)
    const cart = await addCartItem({ nftId: 'nft_001', editionId: 'nft_001-open', quantity: 1 })
    const itemId = cart.items[0]?.id ?? ''
    const results: ActionResult[] = []
    function DoubleProbe() {
      const actions = useCartActions()
      return (
        <button
          type="button"
          onClick={() => {
            const first = actions.setQuantity(itemId, 2)
            const second = actions.setQuantity(itemId, 3)
            void Promise.all([first, second]).then((all) => results.push(...all))
          }}
        >
          Duas vezes
        </button>
      )
    }
    await renderWithProviders(<DoubleProbe />, {
      session: createFakeSession({ guestId: GUEST_ID }),
    })

    await user.click(screen.getByRole('button', { name: 'Duas vezes' }))

    await waitFor(() => {
      expect(results).toHaveLength(2)
    })
    expect(results[0]).toEqual({ ok: true })
    expect(results[1]).toMatchObject({ ok: false, busy: true })
  })

  it('does not let a cart read that started before the change overwrite the new cart', async () => {
    const user = userEvent.setup()
    const hold = gate()
    identity.asGuest(GUEST_ID)
    const before = await addCartItem({
      nftId: 'nft_001',
      editionId: 'nft_001-open',
      quantity: 1,
    })
    const itemId = before.items[0]?.id ?? ''
    const { queryClient } = await renderWithProviders(<QuantityProbe itemId={itemId} />, {
      session: createFakeSession({ guestId: GUEST_ID }),
    })
    const owner = qk.owner.guest(GUEST_ID)
    server.use(
      http.get(
        '*/api/cart',
        async () => {
          await hold.opened
          return HttpResponse.json(before)
        },
        { once: true },
      ),
    )
    const read = queryClient.query(cartQueryOptions(owner)).catch(() => undefined)

    await user.click(screen.getByRole('button', { name: 'Mais um' }))
    await waitFor(() => {
      expect(queryClient.getQueryData<Cart>(qk.cart(owner))?.items[0]?.quantity).toBe(2)
    })
    hold.release()
    await read

    expect(queryClient.getQueryData<Cart>(qk.cart(owner))?.items[0]?.quantity).toBe(2)
  })
})
