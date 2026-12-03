import { createFakeSession } from '@/test/fake-session'
import { renderWithRouter } from '@/test/render-with-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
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

function Opener({ hideOpenerWhenOpen = false }: { hideOpenerWhenOpen?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <AuthProvider session={createFakeSession()}>
      {open && hideOpenerWhenOpen ? null : (
        <button
          type="button"
          onClick={() => {
            setOpen(true)
          }}
        >
          Abrir login
        </button>
      )}
      {open ? (
        <AuthDialog
          mode="login"
          onClose={() => {
            setOpen(false)
          }}
          onSuccess={vi.fn()}
        />
      ) : null}
    </AuthProvider>
  )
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

  it('returns the focus to the element that opened it when Escape closes the dialog', async () => {
    const user = userEvent.setup()
    await renderWithRouter(<Opener />)
    const opener = await screen.findByRole('button', { name: 'Abrir login' })

    await user.click(opener)
    await within(await screen.findByRole('dialog')).findByLabelText('E-mail')
    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(opener).toHaveFocus()
    })
  })

  it('does not fail nor steal the focus when the opener left the document', async () => {
    const user = userEvent.setup()
    await renderWithRouter(<Opener hideOpenerWhenOpen />)

    await user.click(await screen.findByRole('button', { name: 'Abrir login' }))
    await within(await screen.findByRole('dialog')).findByLabelText('E-mail')
    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'Abrir login' })).not.toHaveFocus()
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
