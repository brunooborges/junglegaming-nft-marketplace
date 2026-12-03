import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithRouter } from '@/test/render-with-router'
import { SiteFooter } from './SiteFooter'

describe('SiteFooter', () => {
  it('renders the contentinfo landmark with the three feature medallions', async () => {
    await renderWithRouter(<SiteFooter />)
    const footer = within(await screen.findByRole('contentinfo'))

    expect(footer.getByText('Segurança da carteira')).toBeVisible()
    expect(footer.getByText('Criadores em destaque')).toBeVisible()
    expect(footer.getByText('Alertas de lançamentos')).toBeVisible()
  })

  it('renders the brand band with real contact links', async () => {
    await renderWithRouter(<SiteFooter />)

    expect(await screen.findByRole('link', { name: 'contato@email.com' })).toHaveAttribute(
      'href',
      'mailto:contato@email.com',
    )
    expect(screen.getByRole('link', { name: '+55 11 4002 8922' })).toHaveAttribute(
      'href',
      'tel:+551140028922',
    )
  })

  it('links the collections to the catalog filter', async () => {
    await renderWithRouter(<SiteFooter />)

    const link = await screen.findByRole('link', { name: 'Arte digital' })
    expect(link).toHaveAttribute('href', expect.stringContaining('collections=arte-digital'))
    expect(screen.getByRole('link', { name: 'Arte 3D' })).toHaveAttribute(
      'href',
      expect.stringContaining('collections=arte-3d'),
    )
  })

  it('links only the profile entry of its column and keeps out-of-scope entries as text', async () => {
    await renderWithRouter(<SiteFooter />)
    const column = within(await screen.findByRole('navigation', { name: 'Meu perfil' }))

    expect(column.getByRole('link', { name: 'Meu perfil' })).toHaveAttribute(
      'href',
      '/account/profile',
    )
    expect(column.queryByRole('link', { name: /Minha coleção/ })).not.toBeInTheDocument()
    expect(column.getByText('Minha coleção')).toBeVisible()
  })

  it('marks out-of-scope entries as inert text without any coming-soon notice', async () => {
    await renderWithRouter(<SiteFooter />)
    const nav = await screen.findByRole('navigation', { name: 'Meu perfil' })
    const column = within(nav)

    const inert = nav.querySelectorAll('[data-coming-soon]')
    expect(inert).toHaveLength(4)
    for (const item of inert) {
      expect(item).not.toHaveAttribute('title')
      expect(column.queryByRole('link', { name: item.textContent })).not.toBeInTheDocument()
    }
    expect(column.queryByText(/em breve/i)).not.toBeInTheDocument()
  })

  it('exposes social networks as inert text with decorative icons inside a list', async () => {
    await renderWithRouter(<SiteFooter />)
    const heading = await screen.findByRole('heading', { name: 'Redes sociais' })
    const container = heading.closest('section')
    if (!container) throw new Error('Seção de redes sociais não encontrada')
    const section = within(container)

    expect(section.queryByRole('img')).not.toBeInTheDocument()
    expect(section.queryByAltText('Facebook')).not.toBeInTheDocument()
    const items = section.getAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(items[0]).toHaveTextContent(/^Facebook$/)
    expect(items[4]).toHaveTextContent(/^YouTube$/)
    expect(section.queryByRole('link')).not.toBeInTheDocument()
    expect(section.queryByText(/em breve/i)).not.toBeInTheDocument()
    for (const item of items) {
      expect(item.querySelector('[data-coming-soon]')).not.toBeNull()
    }
  })

  it('shows wallets and the copyright line', async () => {
    await renderWithRouter(<SiteFooter />)

    expect(await screen.findByText(/METAMASK/)).toBeVisible()
    expect(screen.getByText('© 2026 Kurio. Propriedade digital para todos.')).toBeVisible()
  })

  describe('newsletter', () => {
    it('asks for a valid e-mail without claiming success', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteFooter />)

      await user.type(await screen.findByLabelText('E-mail'), 'isto-nao-e-email')
      await user.click(screen.getByRole('button', { name: 'Enviar' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Informe um e-mail válido.')
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('rejects an empty submission', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteFooter />)

      await user.click(await screen.findByRole('button', { name: 'Enviar' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Informe um e-mail válido.')
      expect(screen.getByLabelText('E-mail')).toBeInvalid()
    })

    it('shows no error and no unavailable notice for a valid e-mail', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteFooter />)

      await user.type(await screen.findByLabelText('E-mail'), 'ana@kurio.test')
      await user.click(screen.getByRole('button', { name: 'Enviar' }))

      expect(screen.getByRole('alert')).toBeEmptyDOMElement()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(screen.queryByText(/indisponível/i)).not.toBeInTheDocument()
      expect(screen.getByLabelText('E-mail')).not.toBeInvalid()
    })

    it('mounts the alert region up front and keeps the same node across submissions', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteFooter />)
      const alert = await screen.findByRole('alert')
      expect(alert).toBeEmptyDOMElement()

      await user.click(screen.getByRole('button', { name: 'Enviar' }))
      await user.type(screen.getByLabelText('E-mail'), 'ana@kurio.test')
      await user.click(screen.getByRole('button', { name: 'Enviar' }))

      expect(screen.getByRole('alert')).toBe(alert)
      expect(alert).toBeEmptyDOMElement()
    })

    it('describes the invalid field by the alert and clears the link once valid', async () => {
      const user = userEvent.setup()
      await renderWithRouter(<SiteFooter />)

      await user.click(await screen.findByRole('button', { name: 'Enviar' }))
      const input = screen.getByLabelText('E-mail')
      expect(input).toHaveAccessibleDescription('Informe um e-mail válido.')

      await user.type(input, 'ana@kurio.test')
      await user.click(screen.getByRole('button', { name: 'Enviar' }))
      expect(input).not.toHaveAttribute('aria-describedby')
      expect(input).not.toBeInvalid()
    })
  })
})
