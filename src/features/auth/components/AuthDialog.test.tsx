import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithRouter } from '@/test/render-with-router'
import { createFakeSession } from '@/test/fake-session'
import { AuthProvider } from '../AuthProvider'
import { AuthDialog } from './AuthDialog'
import type { AuthViewProps } from './auth-view'

async function setup(props: Partial<AuthViewProps> = {}) {
  const onClose = vi.fn()
  await renderWithRouter(
    <AuthProvider session={createFakeSession()}>
      <button type="button">Fora do diálogo</button>
      <AuthDialog mode="login" onClose={onClose} onSuccess={vi.fn()} {...props} />
    </AuthProvider>,
  )
  return { onClose, user: userEvent.setup(), dialog: await screen.findByRole('dialog') }
}

describe('AuthDialog', () => {
  it('is a labelled modal dialog described by its subtitle', async () => {
    const { dialog } = await setup()

    expect(dialog).toHaveAccessibleName('Entrar na sua conta')
    expect(dialog).toHaveAccessibleDescription(
      'Entre para gerenciar sua carteira, coleção e perfil de criador.',
    )
  })

  it('uses the register copy in register mode', async () => {
    const { dialog } = await setup({ mode: 'register' })

    expect(dialog).toHaveAccessibleName('Criar conta')
    expect(dialog).toHaveAccessibleDescription(
      'Crie seu perfil de colecionador e conecte uma carteira quando quiser.',
    )
    expect(within(dialog).getByRole('button', { name: 'Criar conta' })).toBeInTheDocument()
  })

  it('focuses the first field on open', async () => {
    const { dialog } = await setup()

    expect(within(dialog).getByLabelText('E-mail')).toHaveFocus()
  })

  it('traps Tab and Shift+Tab inside the dialog', async () => {
    const { dialog, user } = await setup()

    for (let presses = 0; presses < 20; presses += 1) {
      await user.tab()
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    }
    for (let presses = 0; presses < 20; presses += 1) {
      await user.tab({ shift: true })
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('closes with Escape and with the close button', async () => {
    const { onClose, user, dialog } = await setup()

    await user.keyboard('{Escape}')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('links the two modes keeping the redirect and marks the current one', async () => {
    const { dialog } = await setup({ redirect: '/checkout', reason: 'expired' })
    const nav = within(within(dialog).getByRole('navigation', { name: 'Entrar ou criar conta' }))

    expect(nav.getByRole('link', { name: 'Entrar' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Criar conta' })).toHaveAttribute(
      'href',
      '/register?redirect=%2Fcheckout',
    )
    expect(nav.getByRole('link', { name: 'Criar conta' })).not.toHaveAttribute('aria-current')
  })

  it('shows the expired notice only for reason=expired', async () => {
    const { dialog } = await setup({ reason: 'expired' })

    expect(
      within(dialog).getByText('Sua sessão expirou. Entre novamente para continuar.'),
    ).toHaveAttribute('role', 'alert')
  })

  it('has no expired notice by default', async () => {
    const { dialog } = await setup()

    expect(within(dialog).queryByText(/Sua sessão expirou/)).not.toBeInTheDocument()
  })

  it('renders the social buttons disabled with a permanent notice', async () => {
    const { dialog } = await setup()

    const google = within(dialog).getByRole('button', { name: 'Continuar com Google' })
    const facebook = within(dialog).getByRole('button', { name: 'Continuar com Facebook' })
    expect(google).toBeDisabled()
    expect(facebook).toBeDisabled()
    expect(google).toHaveAccessibleDescription('Login social indisponível nesta demonstração.')
    expect(within(dialog).getByText('Login social indisponível nesta demonstração.')).toBeVisible()
  })

  it('renders "Esqueceu a senha?" as inert text', async () => {
    const { dialog } = await setup()

    expect(within(dialog).getByText('Esqueceu a senha?')).toBeVisible()
    expect(within(dialog).queryByRole('link', { name: /Esqueceu/ })).not.toBeInTheDocument()
  })

  it('marks the dialog so the route announcer leaves the focus alone', async () => {
    const { dialog } = await setup()

    expect(dialog).toHaveAttribute('data-auth-dialog')
  })
})
