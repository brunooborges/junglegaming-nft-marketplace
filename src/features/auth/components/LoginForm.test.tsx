import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http/api-error'
import { createFakeSession, OUTCOME } from '@/test/fake-session'
import { AuthProvider } from '../AuthProvider'
import { LoginForm } from './LoginForm'

function setup(session = createFakeSession()) {
  const onSuccess = vi.fn()
  render(
    <AuthProvider session={session}>
      <LoginForm layout="dialog" onSuccess={onSuccess} />
    </AuthProvider>,
  )
  return { session, onSuccess, user: userEvent.setup() }
}

const emailField = () => screen.getByLabelText('E-mail')
const passwordField = () => screen.getByLabelText('Senha', { selector: 'input' })

describe('LoginForm', () => {
  it('shows required errors, marks the fields invalid and focuses the first one', async () => {
    const { user, session } = setup()

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.getByText('Informe seu e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Informe sua senha.')).toBeInTheDocument()
    expect(emailField()).toHaveAttribute('aria-invalid', 'true')
    expect(emailField()).toHaveAccessibleDescription('Informe seu e-mail.')
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true')
    expect(emailField()).toHaveFocus()
    expect(session.login).not.toHaveBeenCalled()
  })

  it('submits the normalized credentials and reports the outcome', async () => {
    const { user, session, onSuccess } = setup()

    await user.type(emailField(), ' Ana@Kurio.test ')
    await user.type(passwordField(), 'Ana@Kurio2026')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledWith(OUTCOME)
    })
    expect(session.login).toHaveBeenCalledWith({
      email: 'ana@kurio.test',
      password: 'Ana@Kurio2026',
    })
  })

  it('submits with Enter from the password field', async () => {
    const { user, session } = setup()

    await user.type(emailField(), 'ana@kurio.test')
    await user.type(passwordField(), 'x{Enter}')

    await waitFor(() => {
      expect(session.login).toHaveBeenCalledTimes(1)
    })
  })

  it('submits once while the request is pending and shows the pending label', async () => {
    const session = createFakeSession()
    let finish!: () => void
    session.login.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => {
            resolve(OUTCOME)
          }
        }),
    )
    const { user } = setup(session)
    await user.type(emailField(), 'ana@kurio.test')
    await user.type(passwordField(), 'x')

    await user.keyboard('{Enter}')
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Entrando…' }))

    expect(session.login).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled()
    finish()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    })
  })

  it('shows a form-level alert for wrong credentials and keeps the form usable', async () => {
    const session = createFakeSession()
    session.login.mockRejectedValue(
      new ApiError({ kind: 'http', code: 'INVALID_CREDENTIALS', status: 401, message: 'x' }),
    )
    const { user, onSuccess } = setup(session)

    await user.type(emailField(), 'ana@kurio.test')
    await user.type(passwordField(), 'errada123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
    expect(onSuccess).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })

  it('does not navigate or announce when the dialog was dismissed before the login resolved', async () => {
    const session = createFakeSession()
    let finish!: () => void
    session.login.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => {
            resolve(OUTCOME)
          }
        }),
    )
    const onSuccess = vi.fn()
    const { unmount } = render(
      <AuthProvider session={session}>
        <LoginForm layout="dialog" onSuccess={onSuccess} />
      </AuthProvider>,
    )
    const user = userEvent.setup()
    await user.type(emailField(), 'ana@kurio.test')
    await user.type(passwordField(), 'x{Enter}')
    await waitFor(() => {
      expect(session.login).toHaveBeenCalled()
    })

    unmount()
    finish()
    await Promise.resolve()
    await Promise.resolve()

    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('does not show a form error when the success handler throws after a good login', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const onSuccess = vi.fn(() => {
      throw new Error('falha ao navegar')
    })
    render(
      <AuthProvider session={createFakeSession()}>
        <LoginForm layout="dialog" onSuccess={onSuccess} />
      </AuthProvider>,
    )
    const user = userEvent.setup()

    await user.type(emailField(), 'ana@kurio.test')
    await user.type(passwordField(), 'x')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled()
    })
    expect(screen.queryByText(/E-mail ou senha|Não foi possível/)).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('shows a connectivity message on network failure', async () => {
    const session = createFakeSession()
    session.login.mockRejectedValue(
      new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'x' }),
    )
    const { user } = setup(session)

    await user.type(emailField(), 'ana@kurio.test')
    await user.type(passwordField(), 'x')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText(/Não foi possível conectar/)).toBeInTheDocument()
  })

  it('clears a field error when the user types in that field again', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await user.type(emailField(), 'a')

    expect(screen.queryByText('Informe seu e-mail.')).not.toBeInTheDocument()
    expect(emailField()).toHaveAttribute('aria-invalid', 'false')
  })

  it('toggles the password visibility from the keyboard (aria-pressed)', async () => {
    const { user } = setup()
    await user.type(passwordField(), 'segredo1')
    const toggle = screen.getByRole('button', { name: 'Mostrar senha' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(passwordField()).toHaveAttribute('type', 'password')

    toggle.focus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: 'Ocultar senha' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(passwordField()).toHaveAttribute('type', 'text')
  })

  it('renders "Esqueceu a senha?" as inert text, never a link or button', () => {
    setup()

    expect(screen.getByText('Esqueceu a senha?')).toBeVisible()
    expect(screen.queryByRole('link', { name: /Esqueceu/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Esqueceu/ })).not.toBeInTheDocument()
  })
})
