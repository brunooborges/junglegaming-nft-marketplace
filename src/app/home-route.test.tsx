import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/features/auth'
import { setupMockServer } from '@/mocks/test/server'
import { routeTree } from '@/routeTree.gen'
import { createFakeSession } from '@/test/fake-session'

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

  it('accepts a single collection string, like the footer links', async () => {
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

    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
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

  it('pushes a history entry for each discrete filter change', async () => {
    const { router, user } = await open('/')
    await untilLoaded(12)
    const initialLength = router.history.length

    await user.click(await screen.findByRole('checkbox', { name: /Música/ }))
    await untilLoaded(7)

    expect(router.history.length).toBe(initialLength + 1)
    expect(router.state.location.search).toEqual({ collections: ['musica'] })
  })

  it('keeps the q param from the URL through filter changes and history navigation', async () => {
    const { router, user } = await open('/?q=Aurora%20Cibern%C3%A9tica')
    await waitFor(() => {
      expect(cardNames()).toEqual(['Aurora Cibernética'])
    })
    expect(router.state.location.search).toEqual({ q: 'Aurora Cibernética' })

    await user.click(await screen.findByRole('checkbox', { name: /Fotografia/ }))
    await waitFor(() => {
      expect(router.state.location.search).toEqual({
        q: 'Aurora Cibernética',
        collections: ['fotografia'],
      })
    })
    expect(await screen.findByRole('heading', { name: 'Nenhum NFT encontrado' })).toBeVisible()

    act(() => {
      router.history.back()
    })
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ q: 'Aurora Cibernética' })
    })
    await waitFor(() => {
      expect(cardNames()).toEqual(['Aurora Cibernética'])
    })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('renders the #catalogo anchor and no search field on /#catalogo', async () => {
    await open('/#catalogo')

    await waitFor(() => {
      expect(document.getElementById('catalogo')).toBeInTheDocument()
    })
    expect(document.getElementById('busca')).toBeNull()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('keeps one document title and one h1 on the page', async () => {
    await open('/')
    await untilLoaded(12)

    expect(document.querySelectorAll('title')).toHaveLength(1)
    expect(document.title).toBe('Kurio · Marketplace de NFTs')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})
