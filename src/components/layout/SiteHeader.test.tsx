import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithRouter } from '@/test/render-with-router'
import { SiteHeader } from './SiteHeader'

async function findSectionNav() {
  return within(await screen.findByRole('navigation', { name: 'Seções do site' }))
}

describe('SiteHeader', () => {
  it('links the wordmark to the home page', async () => {
    await renderWithRouter(<SiteHeader />)

    const wordmark = await screen.findByRole('link', { name: 'Kurio, ir para o início' })
    expect(wordmark).toHaveAttribute('href', '/')
  })

  it('marks Início as the current page on "/"', async () => {
    await renderWithRouter(<SiteHeader />, { path: '/' })
    const nav = await findSectionNav()

    expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Mercado' })).not.toHaveAttribute('aria-current')
  })

  it('marks Mercado as the current page on market routes', async () => {
    await renderWithRouter(<SiteHeader />, { path: '/cart' })
    const nav = await findSectionNav()

    expect(nav.getByRole('link', { name: 'Mercado' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current')
  })

  it('keeps Início current on sign-in and account routes', async () => {
    await renderWithRouter(<SiteHeader />, { path: '/account/profile' })
    const nav = await findSectionNav()

    expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
  })

  it('marks no item as current on unknown routes', async () => {
    await renderWithRouter(<SiteHeader />, { path: '/rota-que-nao-existe' })
    const nav = await findSectionNav()

    expect(nav.queryByRole('link', { current: 'page' })).not.toBeInTheDocument()
  })

  it('renders Criadores and Aprenda as non-interactive items announced as coming soon', async () => {
    await renderWithRouter(<SiteHeader />)
    const nav = await findSectionNav()

    expect(nav.queryByRole('link', { name: /Criadores/ })).not.toBeInTheDocument()
    expect(nav.queryByRole('link', { name: /Aprenda/ })).not.toBeInTheDocument()
    expect(nav.getByText('Criadores')).toBeVisible()
    expect(nav.getByText('Aprenda')).toBeVisible()
    expect(nav.getAllByText('(em breve)')).toHaveLength(2)
    expect(nav.getAllByTitle('Em breve')).toHaveLength(2)
    for (const item of nav.getAllByTitle('Em breve')) {
      expect(item).toHaveAttribute('data-coming-soon')
    }
  })

  it('offers a search link that targets the catalog search anchor', async () => {
    await renderWithRouter(<SiteHeader />)

    const search = await screen.findByRole('link', { name: 'Buscar' })
    expect(search).toHaveAttribute('href', '/#busca')
  })

  it('links the sign-in action to /login', async () => {
    await renderWithRouter(<SiteHeader />)

    const login = await screen.findByRole('link', { name: 'Entrar' })
    expect(login).toHaveAttribute('href', '/login')
  })

  describe('account', () => {
    it('shows the user name and a logout action instead of "Entrar"', async () => {
      const onLogout = vi.fn()
      const user = userEvent.setup()
      await renderWithRouter(<SiteHeader account={{ name: 'Ana Ribeiro', onLogout }} />)

      expect(await screen.findByText('Ana Ribeiro')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Sair' }))

      expect(onLogout).toHaveBeenCalledTimes(1)
    })

    it('keeps plain /login on the home page (nothing to return to)', async () => {
      await renderWithRouter(<SiteHeader />, { path: '/' })

      expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
    })

    it('carries the current page as redirect off the home page', async () => {
      await renderWithRouter(<SiteHeader />, { path: '/nft/nft_001?x=1' })

      expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute(
        'href',
        '/login?redirect=%2Fnft%2Fnft_001%3Fx%3D1',
      )
    })

    it('does not carry a redirect from the auth screens themselves (it would loop)', async () => {
      await renderWithRouter(<SiteHeader />, { path: '/register?redirect=%2Fcart' })

      expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
    })

    it('does not carry a redirect for unknown pages', async () => {
      await renderWithRouter(<SiteHeader />, { path: '/rota-que-nao-existe' })

      expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
    })
  })

  describe('cart', () => {
    it('shows no badge and a plain label when the count is omitted', async () => {
      await renderWithRouter(<SiteHeader />)

      const cart = await screen.findByRole('link', { name: 'Carrinho' })
      expect(cart).toHaveAttribute('href', '/cart')
      expect(within(cart).queryByTestId('cart-badge')).not.toBeInTheDocument()
    })

    it.each([0, -2, Number.NaN, 1.5])('hides the badge for invalid or zero count %s', async (n) => {
      await renderWithRouter(<SiteHeader cartCount={n} />)

      const cart = await screen.findByRole('link', { name: 'Carrinho' })
      expect(within(cart).queryByTestId('cart-badge')).not.toBeInTheDocument()
    })

    it('shows the badge and a plural accessible label when the count is above zero', async () => {
      await renderWithRouter(<SiteHeader cartCount={3} />)

      const cart = await screen.findByRole('link', { name: 'Carrinho, 3 itens' })
      expect(within(cart).getByTestId('cart-badge')).toHaveTextContent('3')
    })

    it('uses the singular label for one item', async () => {
      await renderWithRouter(<SiteHeader cartCount={1} />)

      expect(await screen.findByRole('link', { name: 'Carrinho, 1 item' })).toBeVisible()
    })

    it('caps the visible badge at 99+ while keeping the exact count in the label', async () => {
      await renderWithRouter(<SiteHeader cartCount={150} />)

      const cart = await screen.findByRole('link', { name: 'Carrinho, 150 itens' })
      expect(within(cart).getByTestId('cart-badge')).toHaveTextContent('99+')
    })
  })

  describe('mobile menu', () => {
    it('opens a dialog with the section links and closes on Escape', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteHeader />)

      await user.click(await screen.findByRole('button', { name: 'Abrir menu' }))

      const dialog = await screen.findByRole('dialog', { name: 'Menu' })
      expect(within(dialog).getByRole('link', { name: 'Início' })).toBeVisible()
      expect(within(dialog).getByRole('link', { name: 'Mercado' })).toBeVisible()
      expect(within(dialog).getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('returns focus to the menu button after closing', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteHeader />)
      const trigger = await screen.findByRole('button', { name: 'Abrir menu' })

      await user.click(trigger)
      await screen.findByRole('dialog')
      await user.keyboard('{Escape}')

      expect(trigger).toHaveFocus()
    })

    describe('focus after choosing a link', () => {
      async function renderMenu(path: string) {
        const user = userEvent.setup()
        await renderWithRouter(<p>Página</p>, {
          path,
          layout: (outlet) => (
            <>
              <SiteHeader />
              {outlet}
            </>
          ),
        })
        const trigger = await screen.findByRole('button', { name: 'Abrir menu' })
        await user.click(trigger)
        const dialog = await screen.findByRole('dialog', { name: 'Menu' })
        return { user, trigger, dialog }
      }

      it('returns focus to the menu button when the link targets the current path', async () => {
        const { user, trigger, dialog } = await renderMenu('/')

        await user.click(within(dialog).getByRole('link', { name: 'Início' }))

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        })
        expect(trigger).toHaveFocus()
      })

      it('returns focus to the menu button for a hash-only change on the same path', async () => {
        const { user, trigger, dialog } = await renderMenu('/')

        await user.click(within(dialog).getByRole('link', { name: 'Mercado' }))

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        })
        expect(trigger).toHaveFocus()
      })

      it('returns focus to the menu button when sign-in is chosen while on /login', async () => {
        const { user, trigger, dialog } = await renderMenu('/login')

        await user.click(within(dialog).getByRole('link', { name: 'Entrar' }))

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        })
        expect(trigger).toHaveFocus()
      })

      it('does not steal focus back when the link goes to another path', async () => {
        const { user, trigger, dialog } = await renderMenu('/')

        await user.click(within(dialog).getByRole('link', { name: 'Entrar' }))

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        })
        expect(trigger).not.toHaveFocus()
      })
    })

    it('offers the logout action in the menu for a logged-in user', async () => {
      const onLogout = vi.fn()
      const user = userEvent.setup()
      await renderWithRouter(<SiteHeader account={{ name: 'Ana Ribeiro', onLogout }} />)

      await user.click(await screen.findByRole('button', { name: 'Abrir menu' }))
      const dialog = await screen.findByRole('dialog', { name: 'Menu' })
      expect(within(dialog).getByText('Ana Ribeiro')).toBeInTheDocument()
      expect(within(dialog).queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Sair' }))

      expect(onLogout).toHaveBeenCalledTimes(1)
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
    })

    it('carries the redirect on the menu sign-in link', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteHeader />, { path: '/cart' })

      await user.click(await screen.findByRole('button', { name: 'Abrir menu' }))
      const dialog = await screen.findByRole('dialog', { name: 'Menu' })

      expect(within(dialog).getByRole('link', { name: 'Entrar' })).toHaveAttribute(
        'href',
        '/login?redirect=%2Fcart',
      )
    })

    it('keeps the section nav as the only navigation landmark while closed', async () => {
      await renderWithRouter(<SiteHeader />)
      await findSectionNav()

      expect(screen.getAllByRole('navigation')).toHaveLength(1)
    })
  })
})
