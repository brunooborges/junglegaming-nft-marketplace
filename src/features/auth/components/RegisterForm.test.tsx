import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http/api-error'
import { createFakeSession, OUTCOME } from '@/test/fake-session'
import { AuthProvider } from '../AuthProvider'
import { RegisterForm } from './RegisterForm'

function setup(session = createFakeSession(), layout: 'dialog' | 'page' = 'dialog') {
  const onSuccess = vi.fn()
  render(
    <AuthProvider session={session}>
      <RegisterForm layout={layout} onSuccess={onSuccess} />
    </AuthProvider>,
  )
  return { session, onSuccess, user: userEvent.setup() }
}

const field = (name: string) => screen.getByLabelText(name, { selector: 'input' })

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(field('Nome de usuário'), 'carlos.dev')
  await user.type(field('E-mail'), 'carlos@kurio.test')
  await user.type(field('Senha'), 'Carlos2026x')
  await user.type(field('Confirmar senha'), 'Carlos2026x')
}

describe('RegisterForm', () => {
  it('validates every field, flags them invalid and focuses the first', async () => {
    const { user, session } = setup()

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    for (const name of ['Nome de usuário', 'E-mail', 'Senha', 'Confirmar senha']) {
      expect(field(name)).toHaveAttribute('aria-invalid', 'true')
    }
    expect(field('Nome de usuário')).toHaveFocus()
    expect(session.register).not.toHaveBeenCalled()
  })

  it('reports a confirmation that differs, without calling the server', async () => {
    const { user, session } = setup()
    await fillValid(user)
    await user.clear(field('Confirmar senha'))
    await user.type(field('Confirmar senha'), 'Outra2026x')

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(screen.getByText('As senhas não coincidem.')).toBeInTheDocument()
    expect(field('Confirmar senha')).toHaveFocus()
    expect(session.register).not.toHaveBeenCalled()
  })

  it('registers without sending the confirmation and reports the outcome', async () => {
    const { user, session, onSuccess } = setup()
    await fillValid(user)

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledWith(OUTCOME)
    })
    expect(session.register).toHaveBeenCalledWith({
      username: 'carlos.dev',
      email: 'carlos@kurio.test',
      password: 'Carlos2026x',
    })
  })

  it('maps a 409 conflict to the field that clashed', async () => {
    const session = createFakeSession()
    session.register.mockRejectedValue(
      new ApiError({
        kind: 'http',
        code: 'EMAIL_TAKEN',
        status: 409,
        message: 'x',
        fieldErrors: {
          email: [{ code: 'EMAIL_TAKEN', message: 'x' }],
          username: [{ code: 'USERNAME_TAKEN', message: 'x' }],
        },
      }),
    )
    const { user, onSuccess } = setup(session)
    await fillValid(user)

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Este e-mail já está em uso.')).toBeInTheDocument()
    expect(screen.getByText('Este nome de usuário já está em uso.')).toBeInTheDocument()
    expect(field('E-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Nome de usuário')).toHaveFocus()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('uses the mobile call to action on the full page layout', () => {
    setup(createFakeSession(), 'page')

    expect(screen.getByRole('button', { name: 'Criar perfil' })).toBeInTheDocument()
  })

  it('submits only once for a double click', async () => {
    const session = createFakeSession()
    session.register.mockImplementation(() => new Promise(() => undefined))
    const { user } = setup(session)
    await fillValid(user)

    await user.dblClick(screen.getByRole('button', { name: 'Criar conta' }))

    expect(session.register).toHaveBeenCalledTimes(1)
  })
})
