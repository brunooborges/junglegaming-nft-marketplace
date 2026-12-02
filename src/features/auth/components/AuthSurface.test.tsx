import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { renderWithRouter } from '@/test/render-with-router'
import { createFakeSession, OUTCOME } from '@/test/fake-session'
import type { AuthOutcome } from '../session-manager'
import { AuthProvider } from '../AuthProvider'
import { AuthSurface } from './AuthSurface'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn() } }))

function stubViewport(isDesktop: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: isDesktop,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function setup(isDesktop: boolean, outcome: AuthOutcome = OUTCOME) {
  stubViewport(isDesktop)
  const session = createFakeSession()
  session.login.mockResolvedValue(outcome)
  const onSuccess = vi.fn()
  await renderWithRouter(
    <AuthProvider session={session}>
      <AuthSurface
        mode="login"
        onClose={vi.fn()}
        onSuccess={onSuccess}
        background={<p>Página de fundo</p>}
      />
    </AuthProvider>,
  )
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('E-mail'), 'ana@kurio.test')
  await user.type(screen.getByLabelText('Senha', { selector: 'input' }), 'x')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  return { onSuccess }
}

describe('AuthSurface', () => {
  it('renders a dialog over the background from md up', async () => {
    stubViewport(true)
    await renderWithRouter(
      <AuthProvider session={createFakeSession()}>
        <AuthSurface mode="login" onClose={vi.fn()} onSuccess={vi.fn()} background={<p>Fundo</p>} />
      </AuthProvider>,
    )

    expect(await screen.findByRole('dialog')).toBeVisible()
    expect(screen.getByText('Fundo', { selector: 'p' })).toBeInTheDocument()
  })

  it('renders a full page without the background below md', async () => {
    stubViewport(false)
    await renderWithRouter(
      <AuthProvider session={createFakeSession()}>
        <AuthSurface mode="login" onClose={vi.fn()} onSuccess={vi.fn()} background={<p>Fundo</p>} />
      </AuthProvider>,
    )

    expect(await screen.findByRole('heading', { name: 'Entrar na sua conta' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Fundo')).not.toBeInTheDocument()
  })

  it('announces the cart merge adjustments with a toast before calling onSuccess', async () => {
    const { onSuccess } = await setup(false, {
      ...OUTCOME,
      mergeAdjustments: [{ itemId: 'ci_1', requested: 3, applied: 2, reason: 'CLAMPED_TO_STOCK' }],
    })

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled()
    })
    expect(toast.info).toHaveBeenCalledWith('Alguns itens do carrinho foram ajustados ao estoque.')
  })

  it('warns when the guest cart merge failed (it is retried later)', async () => {
    await setup(false, { ...OUTCOME, mergeFailed: true })

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled()
    })
  })

  it('stays silent when there is nothing to announce', async () => {
    const { onSuccess } = await setup(false)

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled()
    })
    expect(toast.info).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
