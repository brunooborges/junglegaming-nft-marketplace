import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NotFound } from './NotFound'

function renderNotFound() {
  const rootRoute = createRootRoute({ notFoundComponent: NotFound })
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <p>Início</p>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute]),
    history: createMemoryHistory({ initialEntries: ['/rota-que-nao-existe'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('NotFound', () => {
  it('renders the 404 heading in pt-BR', async () => {
    renderNotFound()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeVisible()
  })

  it('links back to the home page', async () => {
    renderNotFound()

    const link = await screen.findByRole('link', { name: 'Início' })
    expect(link).toHaveAttribute('href', '/')
  })

  it('sets a descriptive document title', async () => {
    renderNotFound()

    await screen.findByRole('heading', { level: 1 })
    expect(document.title).toBe('Página não encontrada · Kurio')
  })

  it('asks search engines not to index the page', async () => {
    renderNotFound()

    await screen.findByRole('heading', { level: 1 })
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex',
    )
  })
})
