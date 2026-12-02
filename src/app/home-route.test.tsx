import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/features/auth'
import { setupMockServer } from '@/mocks/test/server'
import { routeTree } from '@/routeTree.gen'
import { createFakeSession } from '@/test/fake-session'

/**
 * A rota `/` real (validateSearch, loader, navegação, histórico) com o servidor mock em Node. O
 * histórico em memória faz o papel do navegador: voltar e avançar restauram o resultado exato.
 */

setupMockServer()

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.scrollIntoView = () => undefined
})

async function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const session = createFakeSession()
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
  return { router, user: userEvent.setup() }
}

function gridItems() {
  return within(screen.getByRole('list', { name: 'NFTs do catálogo' })).queryAllByRole('listitem')
}

function cardNames(): string[] {
  return gridItems().map((item) => within(item).getByRole('heading').textContent)
}

/** A busca validada que o roteador entrega à rota (a URL crua pode ter chaves e valores sujos). */
function matchedSearch(router: Awaited<ReturnType<typeof open>>['router']) {
  return router.state.matches.find((match) => match.routeId === '/')?.search
}

async function untilLoaded(count: number) {
  await waitFor(() => {
    expect(gridItems()).toHaveLength(count)
  })
  await waitFor(() => {
    expect(screen.queryByRole('status', { name: 'Atualizando resultados' })).not.toBeInTheDocument()
  })
}

describe('URL as the catalog state', () => {
  it('filters, then back and forward restore the exact results', async () => {
    const { router, user } = await open('/')
    await untilLoaded(12)
    const initial = cardNames()

    await user.click(await screen.findByRole('checkbox', { name: /Música/ }))
    await untilLoaded(7)
    const filtered = cardNames()
    expect(router.state.location.search).toEqual({ collections: ['musica'] })

    act(() => {
      router.history.back()
    })
    await untilLoaded(12)
    expect(router.state.location.search).toEqual({})
    expect(cardNames()).toEqual(initial)

    act(() => {
      router.history.forward()
    })
    await untilLoaded(7)
    expect(cardNames()).toEqual(filtered)
    expect(screen.getByRole('checkbox', { name: /Música/ })).toBeChecked()
  })

  it('restores the exact results from a copied URL (reload)', async () => {
    await open('/?collections=%5B%22jogos%22%5D&sort=%22price_asc%22&page=1')
    await untilLoaded(6)

    expect(screen.getByRole('checkbox', { name: /Jogos/ })).toBeChecked()
    expect(screen.getByRole('combobox', { name: /Ordenar por/ })).toHaveTextContent('Menor preço')
  })

  it('accepts a single collection string, like the footer links (M7/L10)', async () => {
    const { router } = await open('/?collections=arte-digital')
    await untilLoaded(10)

    expect(matchedSearch(router)).toMatchObject({ collections: ['arte-digital'] })
    expect(screen.getByRole('checkbox', { name: /Arte Digital/ })).toBeChecked()
  })

  it('the footer collection links filter the catalog', async () => {
    const { router, user } = await open('/')
    await untilLoaded(12)

    const footer = screen.getByRole('contentinfo')
    await user.click(within(footer).getByRole('link', { name: 'Fotografia' }))

    await untilLoaded(8)
    expect(router.state.location.search).toEqual({ collections: ['fotografia'] })
  })

  it('falls back to the defaults for garbage in the URL and drops unknown keys', async () => {
    await open('/?tab=bogus&page=-3&collections=nope&scenario=slow&sort=x')
    await untilLoaded(12)

    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0)
    expect(screen.getByRole('combobox', { name: /Ordenar por/ })).toHaveTextContent(
      'Listados recentemente',
    )
  })

  it('a filter change drops the page, and pagination keeps the filters', async () => {
    const { router, user } = await open('/?page=3')
    await untilLoaded(12)
    expect(router.state.location.search).toEqual({ page: 3 })

    await user.click(await screen.findByRole('checkbox', { name: /Ethereum/ }))
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ chains: ['ethereum'] })
    })
    await untilLoaded(12)

    await user.click(screen.getByRole('link', { name: 'Página 2' }))
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ chains: ['ethereum'], page: 2 })
    })
    await untilLoaded(12)
    expect(screen.getByRole('link', { name: 'Página 2' })).toHaveAttribute('aria-current', 'page')
  })

  it('replaces a page beyond the last one with the last page, without a new history entry', async () => {
    const { router } = await open('/?page=99')

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ page: 6 })
    })
    await untilLoaded(4)
    expect(router.history.length).toBe(1)
  })

  it('pushes discrete filters but replaces the debounced search', async () => {
    const { router, user } = await open('/')
    await untilLoaded(12)
    await user.click(await screen.findByRole('checkbox', { name: /Música/ }))
    await untilLoaded(7)
    const lengthAfterFilter = router.history.length

    await user.type(screen.getByRole('searchbox'), 'ritmo{Enter}')
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ collections: ['musica'], q: 'ritmo' })
    })

    expect(router.history.length).toBe(lengthAfterFilter)
    await untilLoaded(1)
  })

  it('puts the search text back in the field when history changes the URL', async () => {
    const { router, user } = await open('/?q=ape')
    await waitFor(() => {
      expect(screen.getByRole('searchbox')).toHaveValue('ape')
    })
    await user.click(await screen.findByRole('checkbox', { name: /Arte Digital/ }))
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ q: 'ape', collections: ['arte-digital'] })
    })
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'aurora{Enter}')
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ q: 'aurora', collections: ['arte-digital'] })
    })

    act(() => {
      router.history.back()
    })

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ q: 'ape' })
    })
    await waitFor(() => {
      expect(screen.getByRole('searchbox')).toHaveValue('ape')
    })
    act(() => {
      router.history.forward()
    })
    await waitFor(() => {
      expect(screen.getByRole('searchbox')).toHaveValue('aurora')
    })
  })

  it('focuses the search field on /#busca and renders the #catalogo anchor', async () => {
    await open('/#busca')

    await waitFor(() => {
      expect(screen.getByRole('searchbox')).toHaveFocus()
    })
    expect(document.getElementById('busca')).toBe(screen.getByRole('searchbox'))
    expect(document.getElementById('catalogo')).toBeInTheDocument()
  })

  it('keeps one document title and one h1 on the page', async () => {
    await open('/')
    await untilLoaded(12)

    expect(document.querySelectorAll('title')).toHaveLength(1)
    expect(document.title).toBe('Kurio · Marketplace de NFTs')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})
