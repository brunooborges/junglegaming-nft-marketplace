import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { NftListPage } from '@/contracts'
import { setupMockServer } from '@/mocks/test/server'
import { fetchFacets, fetchNfts } from '../api'
import { formatPrice } from '../format-price'
import { renderWithRouter } from '@/test/render-with-router'
import { renderCatalog } from './catalog-test-utils'
import { FiltersSheet } from './FiltersSheet'

const { app, server } = setupMockServer()

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.scrollIntoView = () => undefined
})

function gridItems() {
  return within(screen.getByRole('list', { name: 'NFTs do catálogo' })).queryAllByRole('listitem')
}

function cardNames(): string[] {
  return gridItems().map((item) => within(item).getByRole('heading').textContent)
}

async function firstPage(query: Parameters<typeof fetchNfts>[0] = {}): Promise<NftListPage> {
  return fetchNfts(query)
}

function gate() {
  let release: () => void = () => undefined
  const opened = new Promise<void>((resolve) => {
    release = resolve
  })
  return { opened, release }
}

describe('first load', () => {
  it('shows skeletons first, then 12 cards with name, price, image and a link to the NFT', async () => {
    await renderCatalog()

    expect(screen.getByRole('status', { name: 'Carregando NFTs' })).toBeInTheDocument()
    const expected = await firstPage()
    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    expect(screen.queryByRole('status', { name: 'Carregando NFTs' })).not.toBeInTheDocument()
    const [first] = gridItems()
    const nft = expected.items[0]
    if (first === undefined || nft === undefined) throw new Error('catálogo sem itens')
    const link = within(first).getByRole('link')
    expect(link).toHaveAttribute('href', `/nft/${nft.id}`)
    expect(within(first).getByText(nft.name)).toBeInTheDocument()
    expect(within(first).getByText(formatPrice(nft.price))).toBeInTheDocument()
    const image = within(first).getByRole('img')
    expect(image).toHaveAttribute('alt', nft.image.alt)
    expect(image).toHaveAttribute('width')
    expect(image).toHaveAttribute('height')
  })

  it('has the #catalogo anchor around the grid and no search field anchor', async () => {
    await renderCatalog()

    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    expect(document.getElementById('busca')).toBeNull()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(document.getElementById('catalogo')).toContainElement(
      screen.getByRole('list', { name: 'NFTs do catálogo' }),
    )
  })

  it('announces the result count in a polite live region', async () => {
    await renderCatalog()

    expect(await screen.findByText('64 NFTs encontrados')).toBeInTheDocument()
  })

  it('renders no search field and takes no focus with the #catalogo hash', async () => {
    await renderCatalog({}, { path: '/#catalogo' })

    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(document.body).toHaveFocus()
  })
})

describe('filters', () => {
  it('lists the collections and chains with their facet counts', async () => {
    await renderCatalog()

    const arte = await screen.findByRole('checkbox', { name: /Arte Digital/ })
    expect(arte).toHaveAccessibleName('Arte Digital (10)')
    expect(screen.getByRole('checkbox', { name: 'Ethereum (30)' })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(12)
  })

  it('toggles a collection through onSearchChange and narrows the grid', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog()
    const musica = await screen.findByRole('checkbox', { name: /Música/ })

    await user.click(musica)

    expect(onSearchChange).toHaveBeenLastCalledWith({ collections: ['musica'] }, undefined)
    expect(musica).toBeChecked()
    await waitFor(() => {
      expect(screen.getByText('7 NFTs encontrados')).toBeInTheDocument()
    })
    expect(gridItems()).toHaveLength(7)
  })

  it('combines collections and chains and drops the page when a filter changes', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog({ page: 3 })
    await user.click(await screen.findByRole('checkbox', { name: /Jogos/ }))
    await user.click(screen.getByRole('checkbox', { name: /Polygon/ }))

    expect(onSearchChange).toHaveBeenLastCalledWith(
      { collections: ['jogos'], chains: ['polygon'] },
      undefined,
    )
  })

  it('unchecks a selected collection', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog({ collections: ['musica'] })
    const musica = await screen.findByRole('checkbox', { name: /Música/ })
    expect(musica).toBeChecked()

    await user.click(musica)

    expect(onSearchChange).toHaveBeenLastCalledWith({}, undefined)
  })

  it('applies the price range only on "Aplicar" and clears the bounds equal to the facet range', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog()
    const apply = await screen.findByRole('button', { name: 'Aplicar' })
    expect(apply).toBeDisabled()
    expect(screen.getByText('Preço: 0.02 - 12.30 ETH')).toBeInTheDocument()

    const maxThumb = screen.getByRole('slider', { name: 'Preço máximo' })
    expect(maxThumb).toHaveAttribute('aria-valuetext', '12.30 ETH')
    maxThumb.focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('Preço: 0.02 - 12.29 ETH')).toBeInTheDocument()
    expect(maxThumb).toHaveAttribute('aria-valuetext', '12.29 ETH')
    expect(screen.getByRole('slider', { name: 'Preço mínimo' })).toHaveAttribute(
      'aria-valuetext',
      '0.02 ETH',
    )
    expect(onSearchChange).not.toHaveBeenCalled()
    await user.click(apply)

    expect(onSearchChange).toHaveBeenLastCalledWith({ priceMax: '12.29' }, undefined)
  })
})

describe('tabs, sort and pagination', () => {
  it('renders the tabs as links to the tab URL and marks the current one', async () => {
    await renderCatalog({ tab: 'new' }, { path: '/?tab=new' })
    const nav = await screen.findByRole('navigation', { name: 'Seções do catálogo' })

    const novos = within(nav).getByRole('link', { name: 'Novos lançamentos' })
    expect(novos).toHaveAttribute('aria-current', 'page')
    expect(novos).toHaveAttribute('href', expect.stringContaining('tab=new'))
    expect(within(nav).getByRole('link', { name: 'Todos os NFTs' })).not.toHaveAttribute(
      'aria-current',
    )
    expect(within(nav).getByRole('link', { name: 'Em alta' })).toHaveAttribute(
      'href',
      expect.stringContaining('tab=trending'),
    )
  })

  it('shows the current sort and offers the four options', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog({ sort: 'price_asc', page: 2 })
    const trigger = await screen.findByRole('combobox', { name: /Ordenar por/ })
    expect(trigger).toHaveTextContent('Menor preço')

    await user.click(trigger)
    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual([
      'Listados recentemente',
      'Menor preço',
      'Maior preço',
      'Mais populares',
    ])
    await user.click(screen.getByRole('option', { name: 'Maior preço' }))

    expect(onSearchChange).toHaveBeenLastCalledWith({ sort: 'price_desc' }, undefined)
  })

  it('renders numbered pagination as links and marks the current page', async () => {
    await renderCatalog({ page: 2 }, { path: '/?page=2' })
    const nav = await screen.findByRole('navigation', { name: 'Paginação' })

    expect(within(nav).getByRole('link', { name: 'Página 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: 'Página 3' })).toHaveAttribute(
      'href',
      expect.stringContaining('page=3'),
    )
    expect(within(nav).getByRole('link', { name: 'Página anterior' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Próxima página' })).toBeInTheDocument()
  })

  it('shows the requested page of the results', async () => {
    const expected = await firstPage({ page: 2 })
    await renderCatalog({ page: 2 })

    await waitFor(() => {
      expect(cardNames()).toEqual(expected.items.map((nft) => nft.name))
    })
  })

  it('replaces a page beyond the last with the last page', async () => {
    const { onSearchChange } = await renderCatalog({ page: 99 })

    await waitFor(() => {
      expect(onSearchChange).toHaveBeenCalledWith({ page: 6 }, { replace: true })
    })
  })

  it('does not paginate when everything fits in one page', async () => {
    await renderCatalog({ collections: ['assinaturas'] })

    await screen.findByText('5 NFTs encontrados')
    expect(screen.queryByRole('navigation', { name: 'Paginação' })).not.toBeInTheDocument()
  })
})

describe('search from the URL', () => {
  it('filters the results by the q param without rendering a search field', async () => {
    const { onSearchChange } = await renderCatalog({ q: 'Aurora Cibernética' })

    await waitFor(() => {
      expect(cardNames()).toEqual(['Aurora Cibernética'])
    })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(onSearchChange).not.toHaveBeenCalled()
  })

  it('matches the q param against the creator and the collection too', async () => {
    const page = await firstPage()
    const [first] = page.items
    if (first === undefined) throw new Error('catálogo sem itens')
    const byCreator = await firstPage({ q: first.creator.name })
    await renderCatalog({ q: first.creator.name })

    await waitFor(() => {
      expect(cardNames()).toEqual(byCreator.items.map((nft) => nft.name))
    })
    expect(cardNames()).toContain(first.name)
  })
})

describe('states', () => {
  it('shows the empty state with a way to clear the filters', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog({ q: 'zzzz-nao-existe' })

    expect(await screen.findByRole('heading', { name: 'Nenhum NFT encontrado' })).toBeVisible()
    expect(screen.getByText('0 NFTs encontrados')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginação' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({}, undefined)
  })

  it('has no "Limpar filtros" when the empty catalog has nothing to clear (catalog-empty)', async () => {
    app.control.reset(['catalog-empty'])
    await renderCatalog()

    expect(await screen.findByRole('heading', { name: 'Nenhum NFT encontrado' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /NFT em destaque/i })).not.toBeInTheDocument()
  })

  it('shows an error with "Tentar novamente" and recovers on retry', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(
        '*/api/nfts',
        () =>
          HttpResponse.json(
            { error: { code: 'INTERNAL_ERROR', message: 'falha', status: 500 } },
            { status: 500 },
          ),
        { once: true },
      ),
    )
    await renderCatalog()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar os NFTs')
    await user.click(within(alert).getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the filters usable while the list fails', async () => {
    server.use(http.get('*/api/nfts', () => HttpResponse.json({}, { status: 500 })))
    await renderCatalog()

    await screen.findByRole('alert')
    expect(screen.getByRole('checkbox', { name: /Música/ })).toBeEnabled()
  })
})

describe('background refresh (keepPreviousData) and stale responses', () => {
  it('keeps the previous cards and shows the indicator while the next list loads', async () => {
    const user = userEvent.setup()
    const before = await firstPage()
    const after = await firstPage({ collections: ['musica'] })
    const hold = gate()
    await renderCatalog()
    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    server.use(
      http.get('*/api/nfts', async () => {
        await hold.opened
        return HttpResponse.json(after)
      }),
    )

    await user.click(screen.getByRole('checkbox', { name: /Música/ }))

    const indicator = await screen.findByRole('status', { name: 'Atualizando resultados' })
    expect(indicator).toBeVisible()
    expect(cardNames()).toEqual(before.items.map((nft) => nft.name))
    expect(screen.getByRole('list', { name: 'NFTs do catálogo' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
    expect(screen.queryByRole('status', { name: 'Carregando NFTs' })).not.toBeInTheDocument()

    hold.release()

    await waitFor(() => {
      expect(cardNames()).toEqual(after.items.map((nft) => nft.name))
    })
    expect(screen.queryByRole('status', { name: 'Atualizando resultados' })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'NFTs do catálogo' })).toHaveAttribute(
      'aria-busy',
      'false',
    )
  })

  it('never shows the response of an older query that arrives last (out-of-order)', async () => {
    const user = userEvent.setup()
    const older = await firstPage({ sort: 'price_asc' })
    const newer = await firstPage({ sort: 'price_desc' })
    const gates = { price_asc: gate(), price_desc: gate() }
    await renderCatalog()
    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    server.use(
      http.get('*/api/nfts', async ({ request }) => {
        const sort = new URL(request.url).searchParams.get('sort')
        if (sort === 'price_asc') {
          await gates.price_asc.opened
          return HttpResponse.json(older)
        }
        await gates.price_desc.opened
        return HttpResponse.json(newer)
      }),
    )

    const trigger = screen.getByRole('combobox', { name: /Ordenar por/ })
    await user.click(trigger)
    await user.click(screen.getByRole('option', { name: 'Menor preço' }))
    await user.click(screen.getByRole('combobox', { name: /Ordenar por/ }))
    await user.click(screen.getByRole('option', { name: 'Maior preço' }))

    gates.price_desc.release()
    await waitFor(() => {
      expect(cardNames()).toEqual(newer.items.map((nft) => nft.name))
    })
    gates.price_asc.release()

    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(cardNames()).toEqual(newer.items.map((nft) => nft.name))
    expect(cardNames()).not.toEqual(older.items.map((nft) => nft.name))
  })
})

describe('filters sheet (below the desktop breakpoint)', () => {
  it('offers a standalone "Filtros" button in the catalog toolbar, with no search field', async () => {
    await renderCatalog()
    await screen.findByRole('checkbox', { name: /Música/ })

    const button = screen.getByRole('button', { name: 'Filtros' })
    expect(button).toBeEnabled()
    expect(button).toHaveClass('lg:hidden')
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(within(button).queryByTestId('filters-count')).not.toBeInTheDocument()
  })

  it('shows how many filters are active in the button and in its accessible name', async () => {
    await renderCatalog({ collections: ['musica', 'jogos'], priceMax: '2' })

    const button = await screen.findByRole('button', { name: 'Filtros, 3 ativos' })
    expect(within(button).getByTestId('filters-count')).toHaveTextContent('3')
  })

  it('uses the singular when a single filter is active', async () => {
    await renderCatalog({ chains: ['solana'] })

    expect(await screen.findByRole('button', { name: 'Filtros, 1 ativo' })).toBeInTheDocument()
  })

  it('ignores the search text and the tab when counting the filters', async () => {
    await renderCatalog({ q: 'ape', tab: 'new', sort: 'popular' })
    await screen.findByRole('checkbox', { name: /Música/ })

    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument()
  })

  it('opens from the keyboard, applies a filter through the catalog and returns focus on Escape', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = await renderCatalog()
    await screen.findByRole('checkbox', { name: /Música/ })
    const button = screen.getByRole('button', { name: 'Filtros' })

    button.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Filtros' })
    await user.click(within(dialog).getByRole('checkbox', { name: /Fotografia/ }))

    expect(onSearchChange).toHaveBeenLastCalledWith({ collections: ['fotografia'] }, undefined)
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /^Filtros/ })).toHaveFocus()
  })

  it('opens the same filters in a dialog, applies a collection and closes with the button', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const data = await fetchFacets()
    await renderWithRouter(
      <FiltersSheet search={{}} facets={{ status: 'success', data }} onChange={onChange} />,
    )

    await user.click(await screen.findByRole('button', { name: 'Filtros' }))
    const dialog = await screen.findByRole('dialog', { name: 'Filtros' })
    await user.click(within(dialog).getByRole('checkbox', { name: /Fotografia/ }))

    expect(onChange).toHaveBeenLastCalledWith({ collections: ['fotografia'] })
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('does not mount a second set of controls while the sheet is closed', async () => {
    await renderCatalog()
    await screen.findByRole('checkbox', { name: /Música/ })

    expect(screen.getAllByRole('checkbox', { name: /Música/ })).toHaveLength(1)
    expect(screen.getAllByRole('slider')).toHaveLength(2)
  })
})

describe('inert mode (background of the login dialog)', () => {
  it('renders the default catalog without a search handler and without stealing the focus', async () => {
    await renderCatalog({}, { controlled: false })

    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    expect(document.body).toHaveFocus()
  })

  it('ignores filter and search interactions: nothing navigates and the filters stay as they were', async () => {
    const user = userEvent.setup()
    const { router } = await renderCatalog({}, { controlled: false })
    await waitFor(() => {
      expect(gridItems()).toHaveLength(12)
    })
    const before = router.state.location.href

    const musica = await screen.findByRole('checkbox', { name: /Música/ })
    await user.click(musica)

    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(musica).not.toBeChecked()
    expect(router.state.location.href).toBe(before)
    expect(gridItems()).toHaveLength(12)
  })
})
