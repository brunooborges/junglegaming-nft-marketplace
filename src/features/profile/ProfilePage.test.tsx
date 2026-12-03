import { configure, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PUBLIC_FIXTURES } from '@/mocks/seed/constants'
import { setupMockServer } from '@/mocks/test/server'
import { authenticatedSession, renderWithProviders } from '@/test/render-with-providers'
import { authApi, useSessionUser } from '@/features/auth'
import type * as ApiModule from './api'
import { fetchProfile } from './api'
import { ProfilePage } from './components/ProfilePage'

vi.mock('./api', async (importOriginal) => {
  const original = await importOriginal<typeof ApiModule>()
  const { request } = await import('@/lib/http/client')
  const { ProfileSchema } = await import('@/contracts')
  const BOUNDARY = '----kurio-component-test'
  const CRLF = String.fromCharCode(13, 10)
  return {
    ...original,
    uploadAvatar: async (file: File) => {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          resolve(typeof reader.result === 'string' ? reader.result : '')
        }
        reader.onerror = () => {
          reject(new Error('leitura do arquivo falhou'))
        }
        reader.readAsDataURL(file)
      })
      const bytes = Uint8Array.from(Buffer.from(dataUrl.split(',')[1] ?? '', 'base64'))
      const encoder = new TextEncoder()
      const head = encoder.encode(
        [
          `--${BOUNDARY}`,
          'Content-Disposition: form-data; name="file"; filename="avatar"',
          `Content-Type: ${file.type}`,
          '',
          '',
        ].join(CRLF),
      )
      const tail = encoder.encode(`${CRLF}--${BOUNDARY}--${CRLF}`)
      const body = new Uint8Array(new ArrayBuffer(head.length + bytes.length + tail.length))
      body.set(head)
      body.set(bytes, head.length)
      body.set(tail, head.length + bytes.length)
      return request(ProfileSchema, {
        method: 'PUT',
        url: '/me/profile/avatar',
        data: body,
        headers: { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` },

        baseURL: `${window.location.origin}/api`,
        adapter: 'fetch',
      })
    },
  }
})

vi.setConfig({ testTimeout: 20_000 })
configure({ asyncUtilTimeout: 5000 })

const kit = setupMockServer()
const { app, identity, server } = kit
const ANA = PUBLIC_FIXTURES.users.a

function SessionProbe() {
  const user = useSessionUser()
  return (
    <output aria-label="Sessão">
      {user === null ? '-' : `${user.displayName}|${user.avatarUrl ?? ''}`}
    </output>
  )
}

async function renderProfile() {
  const session = authenticatedSession(kit, 'a')
  const rendered = await renderWithProviders(
    <>
      <SessionProbe />
      <ProfilePage />
    </>,
    { session, path: '/account/profile' },
  )
  await screen.findByRole('heading', { name: 'Perfil do colecionador' })
  await waitFor(() => {
    expect(screen.getByLabelText(/^Nome de exibição/)).toHaveValue('Ana Ribeiro')
  })
  return rendered
}

function recordRequests(): string[] {
  const requests: string[] = []
  server.events.on('request:start', ({ request }) => {
    requests.push(`${request.method} ${new URL(request.url).pathname}`)
  })
  return requests
}

afterEach(() => {
  server.events.removeAllListeners()
})

function pngFile(name = 'avatar.png', type = 'image/png', size = 0): File {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
  const file = new File([bytes], name, { type })
  return size === 0 ? file : Object.defineProperty(file, 'size', { value: size })
}

describe('ProfilePage', () => {
  it('prefills the form from the profile, showing the ENS name without .eth', async () => {
    await renderProfile()

    expect(screen.getByLabelText(/^Nome de usuário/)).toHaveValue('anaribeiro')
    expect(screen.getByLabelText(/^E-mail/)).toHaveValue('ana@kurio.test')
    expect(screen.getByLabelText(/^Nome ENS/)).toHaveValue('ana')
    expect(screen.getByLabelText(/^Apelido da carteira/)).toHaveValue('Carteira principal')
    expect(screen.getByText('.eth')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remover avatar' })).toBeDisabled()
  })

  it('shows client-side errors bound by aria-describedby and sends nothing', async () => {
    const user = userEvent.setup()
    await renderProfile()
    const requests = recordRequests()

    await user.clear(screen.getByLabelText(/^Nome de exibição/))
    await user.clear(screen.getByLabelText(/^E-mail/))
    await user.type(screen.getByLabelText(/^Nome de usuário/), ' Inválido')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    const displayName = screen.getByLabelText(/^Nome de exibição/)
    expect(displayName).toHaveAttribute('aria-invalid', 'true')
    const messageId = displayName.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(messageId)).toHaveTextContent('Informe o nome de exibição.')
    expect(screen.getByLabelText(/^E-mail/)).toHaveAccessibleDescription('Informe o e-mail.')
    expect(screen.getByLabelText(/^Nome de usuário/)).toHaveAccessibleDescription(
      'Use de 3 a 30 caracteres: letras minúsculas, números, "_" ou ".".',
    )
    expect(displayName).toHaveFocus()
    expect(requests.filter((entry) => entry.startsWith('PATCH'))).toEqual([])
  })

  it('saves only the changed fields, keeps them after a reload and updates the session name', async () => {
    const user = userEvent.setup()
    await renderProfile()
    await waitFor(() => {
      expect(screen.getByLabelText('Sessão')).toHaveTextContent('Ana Ribeiro|')
    })
    const bodies: unknown[] = []
    server.events.on('request:start', async ({ request }) => {
      if (request.method === 'PATCH') bodies.push(await request.clone().json())
    })

    const name = screen.getByLabelText(/^Nome de exibição/)
    await user.clear(name)
    await user.type(name, 'Ana Souza')
    await user.type(screen.getByLabelText(/^Nome ENS/), '{Backspace}{Backspace}{Backspace}ana-s')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Perfil atualizado.')).toBeInTheDocument()
    expect(bodies).toEqual([{ displayName: 'Ana Souza', ensName: 'ana-s.eth' }])
    await waitFor(() => {
      expect(screen.getByLabelText('Sessão')).toHaveTextContent('Ana Souza|')
    })
    identity.loginAs('a')
    expect(await fetchProfile()).toMatchObject({ displayName: 'Ana Souza', ensName: 'ana-s.eth' })
  })

  it('tells the user when there is nothing to save instead of calling the API', async () => {
    const user = userEvent.setup()
    await renderProfile()
    const requests = recordRequests()

    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Nenhuma alteração para salvar.')).toBeInTheDocument()
    expect(requests.filter((entry) => !entry.startsWith('GET'))).toEqual([])
  })

  it('shows the server field error when the username is taken', async () => {
    const user = userEvent.setup()
    await renderProfile()

    const username = screen.getByLabelText(/^Nome de usuário/)
    await user.clear(username)
    await user.type(username, PUBLIC_FIXTURES.users.b.username)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => {
      expect(username).toHaveAccessibleDescription('Este nome de usuário já está em uso.')
    })
    expect(username).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('Perfil atualizado.')).not.toBeInTheDocument()
    expect(username).toHaveFocus()
  })

  it('shows the deterministic server errors of the form-server-validation scenario', async () => {
    const user = userEvent.setup()
    await renderProfile()
    app.control.setScenarios(['form-server-validation'])

    await user.type(screen.getByLabelText(/^Apelido da carteira/), ' 2')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => {
      expect(screen.getByLabelText(/^Nome ENS/)).toHaveAccessibleDescription(
        'Use um nome ENS válido, como nome.eth.',
      )
    })
  })

  it('shows a form-level message when the service is unavailable', async () => {
    const user = userEvent.setup()
    await renderProfile()
    server.use(
      http.patch('*/me/profile', () =>
        HttpResponse.json(
          {
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Indisponível',
              status: 503,
              requestId: 'req_test',
              retryAfterMs: 1000,
            },
          },
          { status: 503 },
        ),
      ),
    )

    await user.type(screen.getByLabelText(/^Apelido da carteira/), ' 2')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Serviço indisponível no momento. Tente novamente em instantes.',
    )
  })

  describe('avatar', () => {
    it('rejects a wrong type or a big file before sending anything', async () => {
      const user = userEvent.setup({ applyAccept: false })
      await renderProfile()
      const requests = recordRequests()
      const input = screen.getByLabelText('Arquivo do avatar')

      await user.upload(input, pngFile('a.gif', 'image/gif'))
      expect(await screen.findByText('Use uma imagem PNG, JPEG ou WebP.')).toBeInTheDocument()

      await user.upload(input, pngFile('a.png', 'image/png', 2 * 1024 * 1024 + 1))
      expect(await screen.findByText('A imagem deve ter no máximo 2 MB.')).toBeInTheDocument()
      expect(requests.filter((entry) => entry.startsWith('PUT'))).toEqual([])
    })

    it('uploads, shows the new avatar, updates the session and removes it', async () => {
      const user = userEvent.setup()
      await renderProfile()

      await user.upload(screen.getByLabelText('Arquivo do avatar'), pngFile())

      expect(await screen.findByText('Avatar atualizado.')).toBeInTheDocument()
      const image = await screen.findByRole('img', { name: 'Avatar de Ana Ribeiro' })
      expect(image).toHaveAttribute('src', expect.stringMatching(/^data:image\/webp/))
      await waitFor(() => {
        expect(screen.getByLabelText('Sessão')).toHaveTextContent(/\|data:image\/webp/)
      })

      await user.click(screen.getByRole('button', { name: 'Remover avatar' }))

      expect(await screen.findByText('Avatar removido.')).toBeInTheDocument()
      await waitFor(() => {
        expect(screen.queryByRole('img', { name: 'Avatar de Ana Ribeiro' })).not.toBeInTheDocument()
      })
      await waitFor(() => {
        expect(screen.getByLabelText('Sessão')).toHaveTextContent('Ana Ribeiro|')
      })
    })

    it('revokes the preview object URL when the form unmounts mid-upload', async () => {
      const created = vi.fn(() => 'blob:kurio-preview')
      const revoked = vi.fn()
      const originalCreate: unknown = Reflect.get(URL, 'createObjectURL')
      const originalRevoke: unknown = Reflect.get(URL, 'revokeObjectURL')
      Object.assign(URL, { createObjectURL: created, revokeObjectURL: revoked })
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      server.use(
        http.put('*/api/me/profile/avatar', async () => {
          await gate
          return HttpResponse.json({}, { status: 500 })
        }),
      )
      try {
        const user = userEvent.setup()
        const { unmount } = await renderProfile()

        await user.upload(screen.getByLabelText('Arquivo do avatar'), pngFile())
        expect(created).toHaveBeenCalledTimes(1)
        expect(revoked).not.toHaveBeenCalled()
        unmount()

        expect(revoked).toHaveBeenCalledWith('blob:kurio-preview')
      } finally {
        release()
        Object.assign(URL, { createObjectURL: originalCreate, revokeObjectURL: originalRevoke })
      }
    })

    it('shows the server error when the bytes are not an image', async () => {
      const user = userEvent.setup()
      await renderProfile()

      const fake = new File(['isto não é uma imagem'], 'fake.png', { type: 'image/png' })
      await user.upload(screen.getByLabelText('Arquivo do avatar'), fake)

      expect(await screen.findByText('Use uma imagem PNG, JPEG ou WebP.')).toBeInTheDocument()
    })
  })

  describe('password', () => {
    async function fillPasswords(current: string, next: string, confirm: string) {
      const user = userEvent.setup()
      if (current !== '') await user.type(screen.getByLabelText(/^Senha atual/), current)
      if (next !== '') await user.type(screen.getByLabelText(/^Nova senha/), next)
      if (confirm !== '') await user.type(screen.getByLabelText(/^Confirmar nova senha/), confirm)
      await user.click(screen.getByRole('button', { name: 'Salvar' }))
    }

    it('requires every password field once one is filled, without calling the API', async () => {
      await renderProfile()
      const requests = recordRequests()

      await fillPasswords('', 'Nova@12345', '')

      expect(screen.getByLabelText(/^Senha atual/)).toHaveAccessibleDescription(
        'Informe a senha atual.',
      )
      expect(screen.getByLabelText(/^Confirmar nova senha/)).toHaveAccessibleDescription(
        'Confirme a nova senha.',
      )
      expect(requests.filter((entry) => entry.startsWith('POST'))).toEqual([])
    })

    it('shows the server error for a wrong current password', async () => {
      await renderProfile()

      await fillPasswords('Errada@123', 'Nova@12345', 'Nova@12345')

      await waitFor(() => {
        expect(screen.getByLabelText(/^Senha atual/)).toHaveAccessibleDescription(
          'Senha atual incorreta.',
        )
      })
      expect(screen.queryByText('Senha alterada.')).not.toBeInTheDocument()
    })

    it('shows the server error when the new password equals the current one', async () => {
      await renderProfile()

      await fillPasswords(ANA.password, ANA.password, ANA.password)

      await waitFor(() => {
        expect(screen.getByLabelText(/^Nova senha/)).toHaveAccessibleDescription(
          'A nova senha deve ser diferente da atual.',
        )
      })
    })

    it('changes the password, clears the fields and lets the user sign in with the new one', async () => {
      await renderProfile()

      await fillPasswords(ANA.password, 'Nova@12345', 'Nova@12345')

      expect(await screen.findByText('Senha alterada.')).toBeInTheDocument()
      expect(screen.getByLabelText(/^Senha atual/)).toHaveValue('')
      expect(screen.getByLabelText(/^Nova senha/)).toHaveValue('')
      identity.anonymous()
      const response = await authApi.login({ email: ANA.email, password: 'Nova@12345' })
      expect(response.user.id).toBe(ANA.id)
    })

    it('toggles the visibility of each password field', async () => {
      const user = userEvent.setup()
      await renderProfile()

      const current = screen.getByLabelText(/^Senha atual/)
      expect(current).toHaveAttribute('type', 'password')
      await user.click(screen.getByRole('button', { name: 'Mostrar senha atual' }))
      expect(current).toHaveAttribute('type', 'text')
      expect(screen.getByRole('button', { name: 'Ocultar senha atual' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })
  })
})
