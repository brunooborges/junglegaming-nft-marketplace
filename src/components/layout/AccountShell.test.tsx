import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithRouter } from '@/test/render-with-router'
import { AccountShell } from './AccountShell'

async function renderShell(path: string, onLogout = vi.fn()) {
  await renderWithRouter(
    <AccountShell onLogout={onLogout}>
      <p>conteúdo</p>
    </AccountShell>,
    { path },
  )
  return { nav: within(await screen.findByRole('navigation', { name: 'Conta' })), onLogout }
}

describe('AccountShell', () => {
  it('links the two real screens and marks the current one', async () => {
    const { nav } = await renderShell('/account/wallets')

    expect(nav.getByRole('link', { name: 'Dados do perfil' })).toHaveAttribute(
      'href',
      '/account/profile',
    )
    expect(nav.getByRole('link', { name: 'Carteiras' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Dados do perfil' })).not.toHaveAttribute('aria-current')
    expect(screen.getByText('conteúdo')).toBeVisible()
  })

  it('renders the out-of-scope entries as non-interactive "em breve" text', async () => {
    const { nav } = await renderShell('/account/profile')

    for (const label of [
      'Atividade',
      'Lista de interesse',
      'Ofertas',
      'Arquivos baixados',
      'Suporte',
    ]) {
      expect(nav.queryByRole('link', { name: new RegExp(label) })).not.toBeInTheDocument()
      expect(nav.getByText(label).closest('[data-coming-soon]')).not.toBeNull()
    }
  })

  it('calls the logout action from the "Sair" button', async () => {
    const user = userEvent.setup()
    const { nav, onLogout } = await renderShell('/account/profile')

    await user.click(nav.getByRole('button', { name: 'Sair' }))

    expect(onLogout).toHaveBeenCalledTimes(1)
  })
})
