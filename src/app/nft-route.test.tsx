import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { CartSchema, NftDetailSchema, RelatedNftsSchema, type NftDetail } from '@/contracts'
import { AuthProvider, INTENT_KEY, type SessionManager } from '@/features/auth'
import { request } from '@/lib/http/client'
import { GUEST_ID, setupMockServer } from '@/mocks/test/server'
import { routeTree } from '@/routeTree.gen'
import { createFakeSession } from '@/test/fake-session'
import { authenticatedSession, gate } from '@/test/render-with-providers'

/**
 * A rota `/nft/$nftId` real (loader, estados, navegação) com o servidor mock em Node. O layout
 * (desktop x mobile) vem de `matchMedia`, que o jsdom não implementa: cada teste escolhe um.
 */

const kit = setupMockServer()
const { app, server, identity } = kit

type Viewport = 'desktop' | 'mobile'

function setViewport(viewport: Viewport): void {
  window.matchMedia = (query: string) =>
    ({
      matches: viewport === 'desktop' && query.includes('min-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList
}

function firstOf<T>(items: readonly T[]): T {
  const [item] = items
  if (item === undefined) throw new Error('a lista está vazia')
  return item
}

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.scrollIntoView = () => undefined
})

beforeEach(() => {
  setViewport('desktop')
  sessionStorage.clear()
})

interface OpenOptions {
  session?: SessionManager
  viewport?: Viewport
}

async function open(path: string, options: OpenOptions = {}) {
  setViewport(options.viewport ?? 'desktop')
  const session = options.session ?? guest()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient, session },
  })
  await router.load()
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider session={session}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { router, queryClient, session, user: userEvent.setup() }
}

function guest() {
  identity.asGuest(GUEST_ID)
  return createFakeSession({ guestId: GUEST_ID })
}

const fetchDetail = (id: string): Promise<NftDetail> =>
  request(NftDetailSchema, { url: `/nfts/${id}` })

/** A seção do produto é uma região com o nome do NFT (título + controles de compra). */
async function productRegion(name: string) {
  return within(await screen.findByRole('region', { name }))
}

describe('direct access', () => {
  it('shows a skeleton first and then the NFT (desktop)', async () => {
    const nft = await fetchDetail('nft_001')
    const hold = gate()
    server.use(
      http.get('*/api/nfts/nft_001', async () => {
        await hold.opened
        return HttpResponse.json(nft)
      }),
    )
    await open('/nft/nft_001')

    expect(screen.getByRole('status', { name: 'Carregando NFT' })).toBeInTheDocument()
    hold.release()
    expect(await screen.findByRole('heading', { level: 1, name: nft.name })).toBeVisible()
    expect(screen.queryByRole('status', { name: 'Carregando NFT' })).not.toBeInTheDocument()
    const product = await productRegion(nft.name)
    expect(product.getByText(nft.description)).toBeVisible()
    expect(product.getByText(/ID do token/)).toBeVisible()
  })

  it('renders the not-found page for an unknown id', async () => {
    await open('/nft/nft_999')

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
    expect(screen.queryByRole('heading', { level: 1, name: /Aurora/ })).not.toBeInTheDocument()
  })

  it('does not retry a 404 (one request)', async () => {
    let calls = 0
    server.use(
      http.get('*/api/nfts/:nftId', () => {
        calls += 1
        return HttpResponse.json(
          { error: { code: 'NFT_NOT_FOUND', message: 'não existe', status: 404 } },
          { status: 404 },
        )
      }),
    )
    await open('/nft/nft_999')

    await screen.findByRole('heading', { name: 'Página não encontrada' })
    expect(calls).toBe(1)
  })

  it('treats hostile ids as plain unknown ids', async () => {
    await open('/nft/..%2F..%2Fme%2Ffavorites')

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })

  it('shows an error with "Tentar novamente" on a server failure and recovers', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(
        '*/api/nfts/:nftId',
        () =>
          HttpResponse.json(
            { error: { code: 'INTERNAL_ERROR', message: 'falha', status: 500 } },
            { status: 500 },
          ),
        { once: true },
      ),
    )
    await open('/nft/nft_001')

    const message = await screen.findByText(/Não foi possível carregar este NFT/)
    const alert = message.closest<HTMLElement>('[role="alert"]')
    if (alert === null) throw new Error('o erro deveria estar num role=alert')
    await user.click(within(alert).getByRole('button', { name: 'Tentar novamente' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aurora Cibernética' }),
    ).toBeVisible()
  })
})

describe('gallery', () => {
  it('is a radio group of thumbnails operable by arrow keys, and the main image follows', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_002')
    const nft = await fetchDetail('nft_002')
    expect(nft.images.length).toBeGreaterThan(1)

    const group = await screen.findByRole('radiogroup', { name: 'Imagens do NFT' })
    const thumbs = within(group).getAllByRole('radio')
    expect(thumbs).toHaveLength(nft.images.length)
    expect(thumbs[0]).toBeChecked()
    expect(screen.getByRole('img', { name: nft.images[0]?.alt })).toHaveAttribute(
      'src',
      nft.images[0]?.src,
    )

    thumbs[0]?.focus()
    // O Radix move o foco num `setTimeout` e só marca o rádio se a tecla ainda estiver apertada:
    // segurar a seta até a mudança imita o toque real (o `user.keyboard('{ArrowDown}')` solta na hora).
    await user.keyboard('{ArrowDown>}')
    await waitFor(() => {
      expect(thumbs[1]).toBeChecked()
    })
    await user.keyboard('{/ArrowDown}')

    expect(thumbs[1]).toHaveFocus()
    const main = screen.getByTestId('gallery-main')
    expect(main).toHaveAttribute('alt', nft.images[1]?.alt)
    expect(main).toHaveAttribute('src', nft.images[1]?.src)
  })

  it('has no thumbnail strip when the NFT has a single image', async () => {
    const nft = await fetchDetail('nft_003')
    expect(nft.images).toHaveLength(1)
    await open('/nft/nft_003')

    await screen.findByRole('heading', { level: 1, name: nft.name })
    expect(screen.queryByRole('radiogroup', { name: 'Imagens do NFT' })).not.toBeInTheDocument()
    expect(screen.getByTestId('gallery-main')).toHaveAttribute('src', nft.images[0]?.src)
  })
})

describe('editions', () => {
  it('defaults to the cheapest purchasable edition and shows its price', async () => {
    await open('/nft/nft_001')
    const nft = await fetchDetail('nft_001')
    const product = await productRegion(nft.name)

    const group = product.getByRole('radiogroup', { name: 'Edição' })
    expect(
      within(group)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['1/1', '1/10', '1/50', 'ABERTA'])
    expect(within(group).getByRole('radio', { name: 'ABERTA' })).toBeChecked()
    expect(product.getByText('0.08 ETH')).toBeVisible()
  })

  it('changes the price when another edition is picked', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_001')
    const product = await productRegion('Aurora Cibernética')

    await user.click(product.getByRole('radio', { name: '1/10' }))

    expect(product.getByRole('radio', { name: '1/10' })).toBeChecked()
    expect(product.getByText('1.25 ETH')).toBeVisible()
  })

  it('disables a sold-out edition and says why, accessibly', async () => {
    await open('/nft/nft_002')
    const product = await productRegion((await fetchDetail('nft_002')).name)

    const soldOut = product.getByRole('radio', { name: '1/1' })
    expect(soldOut).toBeDisabled()
    expect(soldOut).toHaveAccessibleDescription('Esgotada')
    expect(product.getByText('Esgotada')).toBeVisible()
  })

  it('disables an edition that is not offered and says why', async () => {
    await open('/nft/nft_008')
    const nft = await fetchDetail('nft_008')
    const product = await productRegion(nft.name)

    const notOffered = product.getByRole('radio', { name: '1/1' })
    expect(notOffered).toBeDisabled()
    expect(notOffered).toHaveAccessibleDescription('Não oferecida para este NFT')
  })

  it('does not select a disabled edition', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_002')
    const product = await productRegion((await fetchDetail('nft_002')).name)

    await user.click(product.getByRole('radio', { name: '1/1' }))

    expect(product.getByRole('radio', { name: '1/1' })).not.toBeChecked()
  })

  it('shows an out-of-stock state with the purchase actions disabled when nothing can be bought', async () => {
    await open('/nft/nft_005')
    const nft = await fetchDetail('nft_005')
    const product = await productRegion(nft.name)

    expect(product.getByText('Esgotado')).toBeVisible()
    expect(product.getByRole('button', { name: 'Comprar' })).toBeDisabled()
    expect(product.getByRole('button', { name: 'Aumentar quantidade' })).toBeDisabled()
    for (const radio of product.getAllByRole('radio', { name: /^(1\/1|1\/10|1\/50|ABERTA)$/ })) {
      expect(radio).toBeDisabled()
    }
  })
})

describe('quantity stepper', () => {
  it('starts at 1, with minus disabled', async () => {
    await open('/nft/nft_001')
    const product = await productRegion('Aurora Cibernética')

    expect(product.getByRole('status', { name: 'Quantidade' })).toHaveTextContent('1')
    expect(product.getByRole('button', { name: 'Diminuir quantidade' })).toBeDisabled()
    expect(product.getByRole('button', { name: 'Aumentar quantidade' })).toBeEnabled()
  })

  it('is capped by the stock of the selected edition and says so', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_006')
    const nft = await fetchDetail('nft_006')
    const product = await productRegion(nft.name)
    await user.click(product.getByRole('radio', { name: '1/10' })) // estoque 2 (< máx. por pedido 5)

    const plus = product.getByRole('button', { name: 'Aumentar quantidade' })
    await user.click(plus)
    await user.click(plus)

    expect(product.getByRole('status', { name: 'Quantidade' })).toHaveTextContent('2')
    expect(plus).toBeDisabled()
    expect(product.getByText('Estoque limitado a 2 unidades')).toBeVisible()
    expect(plus).toHaveAccessibleDescription('Estoque limitado a 2 unidades')
  })

  it('is capped by the per-order limit when the stock is larger', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_001')
    const product = await productRegion('Aurora Cibernética')
    await user.click(product.getByRole('radio', { name: '1/10' })) // estoque 10, máx. 5

    const plus = product.getByRole('button', { name: 'Aumentar quantidade' })
    for (let i = 0; i < 8; i += 1) await user.click(plus)

    expect(product.getByRole('status', { name: 'Quantidade' })).toHaveTextContent('5')
    expect(product.getByText('Máximo de 5 por pedido')).toBeVisible()
  })

  it('goes down again and clamps when another edition has a smaller cap', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_001')
    const product = await productRegion('Aurora Cibernética')
    await user.click(product.getByRole('radio', { name: '1/10' }))
    const plus = product.getByRole('button', { name: 'Aumentar quantidade' })
    await user.click(plus)
    await user.click(plus)
    await user.click(plus)
    expect(product.getByRole('status', { name: 'Quantidade' })).toHaveTextContent('4')

    await user.click(product.getByRole('button', { name: 'Diminuir quantidade' }))
    expect(product.getByRole('status', { name: 'Quantidade' })).toHaveTextContent('3')

    await user.click(product.getByRole('radio', { name: '1/50' })) // máx. 10: mantém
    expect(product.getByRole('status', { name: 'Quantidade' })).toHaveTextContent('3')
  })
})

describe('add to cart', () => {
  it('adds the selected edition and quantity to the guest cart and announces it', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_001')
    const product = await productRegion('Aurora Cibernética')
    await user.click(product.getByRole('radio', { name: '1/10' }))
    await user.click(product.getByRole('button', { name: 'Aumentar quantidade' }))

    await user.click(product.getByRole('button', { name: 'Comprar' }))

    expect(
      await screen.findByText('Adicionado ao carrinho: Aurora Cibernética, edição 1/10 × 2.'),
    ).toBeInTheDocument()
    const cart = await request(CartSchema, { url: '/cart' })
    expect(cart.items).toMatchObject([
      { nftId: 'nft_001', editionId: 'nft_001-1of10', quantity: 2 },
    ])
  })

  it('explains a refusal from the server and does not fake success', async () => {
    const user = userEvent.setup()
    identity.asGuest(GUEST_ID)
    await request(CartSchema, {
      method: 'POST',
      url: '/cart/items',
      data: { nftId: 'nft_006', editionId: 'nft_006-1of10', quantity: 2 },
    })
    await open('/nft/nft_006')
    const nft = await fetchDetail('nft_006')
    const product = await productRegion(nft.name)
    await user.click(product.getByRole('radio', { name: '1/10' })) // estoque 2, já no carrinho

    await user.click(product.getByRole('button', { name: 'Comprar' }))

    expect(await screen.findByText(/Você já tem 2 no carrinho/)).toBeInTheDocument()
    expect(screen.queryByText(/Adicionado ao carrinho/)).not.toBeInTheDocument()
    const cart = await request(CartSchema, { url: '/cart' })
    expect(cart.items[0]?.quantity).toBe(2)
  })
})

describe('favorites', () => {
  it('sends a guest to the login with the redirect back and a pending intent (D2)', async () => {
    const user = userEvent.setup()
    const { router } = await open('/nft/nft_002')
    const product = await productRegion((await fetchDetail('nft_002')).name)

    await user.click(product.getByRole('button', { name: 'Favoritar' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toMatchObject({ redirect: '/nft/nft_002' })
    expect(JSON.parse(sessionStorage.getItem(INTENT_KEY) ?? 'null')).toMatchObject({
      type: 'favorite',
      nftId: 'nft_002',
    })
  })

  it('favorites optimistically for a user and announces it', async () => {
    const user = userEvent.setup()
    const session = authenticatedSession(kit, 'a')
    await open('/nft/nft_002', { session })
    const product = await productRegion((await fetchDetail('nft_002')).name)
    const button = product.getByRole('button', { name: 'Favoritar' })
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-pressed', 'false')
      expect(button).toBeEnabled()
    })

    await user.click(button)

    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('Adicionado aos favoritos.')).toBeInTheDocument()
  })

  it('shows an NFT the user already favorited as pressed after a fresh load', async () => {
    const session = authenticatedSession(kit, 'a')
    await open('/nft/nft_001', { session })
    const product = await productRegion('Aurora Cibernética')

    await waitFor(() => {
      expect(product.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })
  })

  it('rolls back and announces the error when the favorite fails (favorite-fail)', async () => {
    const user = userEvent.setup()
    const session = authenticatedSession(kit, 'a')
    app.control.setScenarios(['favorite-fail'])
    await open('/nft/nft_002', { session })
    const product = await productRegion((await fetchDetail('nft_002')).name)
    const button = product.getByRole('button', { name: 'Favoritar' })
    await waitFor(() => {
      expect(button).toBeEnabled()
    })

    await user.click(button)

    expect(await screen.findByText(/Não foi possível adicionar aos favoritos/)).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('applies the pending favorite after login when the redirect matches (D2)', async () => {
    sessionStorage.setItem(
      INTENT_KEY,
      JSON.stringify({ type: 'favorite', nftId: 'nft_002', redirect: '/nft/nft_002' }),
    )
    const session = authenticatedSession(kit, 'a')
    await open('/nft/nft_002', { session })

    expect(await screen.findByText('Adicionado aos favoritos.')).toBeInTheDocument()
    const product = await productRegion((await fetchDetail('nft_002')).name)
    expect(product.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

describe('related NFTs (CAT-5)', () => {
  it('lists up to four related NFTs with the catalog card, each linking to its own detail', async () => {
    await open('/nft/nft_001')
    const { items: related } = await request(RelatedNftsSchema, {
      url: '/nfts/nft_001/related',
    })
    expect(related.length).toBeGreaterThan(0)

    const list = await screen.findByRole('list', { name: 'Mais desta coleção' })
    const links = within(list).getAllByRole('link')
    expect(links).toHaveLength(related.length)
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      related.map((item) => `/nft/${item.id}`),
    )
    expect(screen.getByRole('heading', { name: 'Mais desta coleção' })).toBeVisible()
  })

  it('leaves the section out when the related list is empty or fails, without breaking the page', async () => {
    server.use(http.get('*/api/nfts/:nftId/related', () => HttpResponse.json({ items: [] })))
    await open('/nft/nft_001')

    await screen.findByRole('heading', { level: 1, name: 'Aurora Cibernética' })
    await waitFor(() => {
      expect(
        screen.queryByRole('status', { name: 'Carregando relacionados' }),
      ).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('heading', { name: 'Mais desta coleção' })).not.toBeInTheDocument()
  })

  it('navigates to the related NFT', async () => {
    const user = userEvent.setup()
    const { router } = await open('/nft/nft_001')
    const list = await screen.findByRole('list', { name: 'Mais desta coleção' })

    await user.click(firstOf(within(list).getAllByRole('link')))

    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe('/nft/nft_001')
    })
    expect(router.state.location.pathname).toMatch(/^\/nft\/nft_\d+$/)
  })
})

describe('share links', () => {
  it('are inert and say they are unavailable, never a fake share', async () => {
    await open('/nft/nft_001')
    const product = await productRegion('Aurora Cibernética')

    expect(product.getByText('Compartilhar este NFT:')).toBeVisible()
    expect(product.queryByRole('link', { name: /LinkedIn/ })).not.toBeInTheDocument()
    expect(product.getByText('LinkedIn').closest('[data-coming-soon]')).toHaveTextContent(
      'em breve',
    )
  })
})

describe('mobile layout', () => {
  it('shows the buy bar with quantity, price, buy and add-to-cart, and no desktop-only controls', async () => {
    await open('/nft/nft_001', { viewport: 'mobile' })
    const nft = await fetchDetail('nft_001')
    await screen.findByRole('heading', { level: 1, name: nft.name })

    const bar = within(screen.getByRole('region', { name: 'Comprar' }))
    expect(bar.getByText('Qtd.')).toBeVisible()
    expect(bar.getByRole('button', { name: 'Comprar NFT' })).toBeEnabled()
    expect(bar.getByRole('button', { name: 'Adicionar ao carrinho' })).toBeEnabled()
    expect(bar.getByText('0.08 ETH')).toBeVisible()
    expect(screen.queryByText('Compartilhar este NFT:')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeVisible()
  })

  it('has one favorite control, one stepper and one edition selector (no duplicated layout)', async () => {
    await open('/nft/nft_001', { viewport: 'mobile' })
    await screen.findByRole('heading', { level: 1, name: 'Aurora Cibernética' })

    expect(screen.getAllByRole('button', { name: 'Favoritar' })).toHaveLength(1)
    expect(screen.getAllByRole('radiogroup', { name: 'Edição' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Aumentar quantidade' })).toHaveLength(1)
  })

  it('adds to the cart from the cart icon button', async () => {
    const user = userEvent.setup()
    await open('/nft/nft_001', { viewport: 'mobile' })
    await screen.findByRole('heading', { level: 1, name: 'Aurora Cibernética' })

    await user.click(screen.getByRole('button', { name: 'Adicionar ao carrinho' }))

    expect(
      await screen.findByText(/Adicionado ao carrinho: Aurora Cibernética/),
    ).toBeInTheDocument()
    const cart = await request(CartSchema, { url: '/cart' })
    expect(cart.items).toHaveLength(1)
  })

  it('the back button goes home when there is no history', async () => {
    const user = userEvent.setup()
    const { router } = await open('/nft/nft_001', { viewport: 'mobile' })
    await screen.findByRole('heading', { level: 1, name: 'Aurora Cibernética' })

    await user.click(screen.getByRole('button', { name: 'Voltar' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
  })

  it('hides the site chrome (header, footer, tab bar) like the Figma frame', async () => {
    await open('/nft/nft_001', { viewport: 'mobile' })
    await screen.findByRole('heading', { level: 1, name: 'Aurora Cibernética' })

    for (const landmark of [
      screen.getByRole('banner', { hidden: true }),
      screen.getByRole('contentinfo', { hidden: true }),
    ]) {
      expect(landmark.parentElement).toHaveClass('max-md:hidden')
    }
  })
})

describe('navigation from the catalog', () => {
  it('the home cards link to the real detail route', async () => {
    const user = userEvent.setup()
    const { router } = await open('/')
    const list = await screen.findByRole('list', { name: 'NFTs do catálogo' })

    await user.click(firstOf(within(list).getAllByRole('link')))

    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/nft\/nft_\d+$/)
    })
    expect(await screen.findByRole('heading', { level: 1 })).toBeVisible()
  })
})
