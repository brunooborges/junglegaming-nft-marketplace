import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithRouter } from '@/test/render-with-router'
import { MobileTabBar } from './MobileTabBar'

async function findTabBar() {
  return within(await screen.findByRole('navigation', { name: 'Navegação rápida' }))
}

describe('MobileTabBar', () => {
  it('exposes real links with accessible names', async () => {
    await renderWithRouter(<MobileTabBar />)
    const bar = await findTabBar()

    expect(bar.getByRole('link', { name: 'Início' })).toHaveAttribute('href', '/')
    expect(bar.getByRole('link', { name: 'Buscar' })).toHaveAttribute('href', '/#catalogo')
    expect(bar.getByRole('link', { name: 'Carrinho' })).toHaveAttribute('href', '/cart')
    expect(bar.getByRole('link', { name: 'Minha conta' })).toHaveAttribute(
      'href',
      '/account/profile',
    )
  })

  it('renders Favoritos as non-interactive text marked as out of scope', async () => {
    await renderWithRouter(<MobileTabBar />)
    const bar = await findTabBar()

    expect(bar.queryByRole('link', { name: /Favoritos/ })).not.toBeInTheDocument()
    expect(bar.getByText('Favoritos')).toBeInTheDocument()
    expect(bar.queryByText(/em breve/i)).not.toBeInTheDocument()
    expect(bar.getByText('Favoritos').closest('[data-coming-soon]')).not.toBeNull()
  })

  it('uses a landmark name distinct from the header section navigation', async () => {
    await renderWithRouter(<MobileTabBar />)

    expect(await screen.findByRole('navigation', { name: 'Navegação rápida' })).toBeVisible()
    expect(screen.queryByRole('navigation', { name: /principal/i })).not.toBeInTheDocument()
  })

  it('keeps every icon decorative', async () => {
    await renderWithRouter(<MobileTabBar />)
    const nav = await screen.findByRole('navigation', { name: 'Navegação rápida' })

    expect(within(nav).queryAllByRole('img')).toHaveLength(0)
    for (const image of nav.querySelectorAll('img')) {
      expect(image).toHaveAttribute('alt', '')
    }
  })

  it('marks the tab of the current route', async () => {
    await renderWithRouter(<MobileTabBar />, { path: '/cart' })
    const bar = await findTabBar()

    expect(bar.getByRole('link', { name: 'Carrinho' })).toHaveAttribute('aria-current', 'page')
    expect(bar.getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current')
  })

  it('marks Início on the home route', async () => {
    await renderWithRouter(<MobileTabBar />, { path: '/' })
    const bar = await findTabBar()

    expect(bar.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
  })

  it('marks Minha conta on account routes', async () => {
    await renderWithRouter(<MobileTabBar />, { path: '/account/wallets' })
    const bar = await findTabBar()

    expect(bar.getByRole('link', { name: 'Minha conta' })).toHaveAttribute('aria-current', 'page')
  })

  it('includes the item count in the cart label when it is above zero', async () => {
    await renderWithRouter(<MobileTabBar cartCount={2} />)
    const bar = await findTabBar()

    expect(bar.getByRole('link', { name: 'Carrinho, 2 itens' })).toBeVisible()
  })
})
