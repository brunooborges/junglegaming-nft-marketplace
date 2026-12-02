import { configure, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CreateWalletRequest, Wallet } from '@/contracts'
import { isApiError } from '@/lib/http/api-error'
import { setupMockServer } from '@/mocks/test/server'
import { authenticatedSession, renderWithProviders } from '@/test/render-with-providers'
import { createWallet, fetchWallets } from './api'
import { WalletsPage } from './components/WalletsPage'
import type { WalletFormValues } from './form'

const kit = setupMockServer()
const { app, identity, server } = kit

const ETH_ADDRESS = '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2'
/** A seed já usa este endereço na carteira da usuária B. */
const SOLANA_ADDRESS = 'YBwT3RqXDue2vCE4czVvPUzeE8JJuSXGYBwT3RqXDue2'
const OTHER_SOLANA_ADDRESS = '4Nd1mYVLpbJ8Z8yUQ9dKq3QvVd6cJj3W8rQ8nZsHk9fE'

/** Preencher dez campos tecla a tecla passa dos 5 s padrão quando a máquina está ocupada. */
vi.setConfig({ testTimeout: 20_000 })
configure({ asyncUtilTimeout: 5000 })

type Who = 'a' | 'b' | 'nobody'

/** Usuária sem carteiras: a seed dá uma principal à B, então ela é removida do banco. */
function removeWalletsOf(userId: string): void {
  app.db.transaction((draft) => {
    for (const wallet of Object.values(draft.wallets)) {
      if (wallet.userId === userId) Reflect.deleteProperty(draft.wallets, wallet.id)
    }
  })
}

async function renderWallets(who: Who = 'a') {
  if (who === 'nobody') removeWalletsOf('usr_b')
  const session = authenticatedSession(kit, who === 'a' ? 'a' : 'b')
  const rendered = await renderWithProviders(<WalletsPage />, {
    session,
    path: '/account/wallets',
  })
  await screen.findByRole('region', { name: 'Carteira principal' })
  // Os formulários só aparecem depois que a lista carrega.
  await screen.findByRole('region', { name: 'Carteira secundária' })
  return rendered
}

const primary = () => within(screen.getByRole('region', { name: 'Carteira principal' }))
const secondary = () => within(screen.getByRole('region', { name: 'Carteira secundária' }))

function recordBodies(method: string): unknown[] {
  const bodies: unknown[] = []
  server.events.on('request:start', async ({ request }) => {
    if (request.method === method) bodies.push(await request.clone().json())
  })
  return bodies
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

type Scope = ReturnType<typeof primary>

async function fillWallet(scope: Scope, values: Partial<WalletFormValues>) {
  const user = userEvent.setup()
  const text: [RegExp, string | undefined][] = [
    [/^Nome de exibição/, values.displayName],
    [/^Apelido da carteira/, values.nickname],
    [/^Nome do perfil/, values.profileName],
    [/^Endereço da carteira/, values.address],
    [/^ENS ou carteira secundária/, values.secondaryEnsOrAddress],
    [/^Código de indicação/, values.referralCode],
    [/^E-mail/, values.email],
    [/^Nome ENS/, values.ensName],
  ]
  for (const [label, value] of text) {
    if (value === undefined) continue
    const input = scope.getByLabelText(label)
    await user.clear(input)
    if (value !== '') await user.type(input, value)
  }
  if (values.network !== undefined) {
    await user.selectOptions(scope.getByLabelText(/^Rede/), values.network)
  }
  if (values.walletType !== undefined) {
    await user.selectOptions(scope.getByLabelText(/^Tipo de carteira/), values.walletType)
  }
}

const NEW_REQUEST = {
  role: 'primary',
  displayName: 'Beatriz Lima',
  nickname: 'Cofre',
  network: 'ethereum',
  profileName: 'Bia',
  address: ETH_ADDRESS,
  secondaryEnsOrAddress: null,
  walletType: 'coinbase',
  referralCode: 'GREENMINT',
  email: 'beatriz@kurio.test',
  ensName: 'bia.eth',
} as const satisfies CreateWalletRequest

const NEW_WALLET: Partial<WalletFormValues> = {
  displayName: 'Beatriz Lima',
  nickname: 'Cofre',
  network: 'ethereum',
  profileName: 'Bia',
  address: ETH_ADDRESS,
  walletType: 'coinbase',
  referralCode: 'GREENMINT',
  email: 'beatriz@kurio.test',
  ensName: 'bia',
}

async function savedWallets(who: 'a' | 'b'): Promise<Wallet[]> {
  identity.loginAs(who)
  return (await fetchWallets()).items
}

describe('WalletsPage', () => {
  it('shows both saved wallets prefilled, with the secondary as its own wallet', async () => {
    await renderWallets('a')

    expect(primary().getByLabelText(/^Apelido da carteira/)).toHaveValue('Carteira principal')
    expect(primary().getByLabelText(/^Endereço da carteira/)).toHaveValue(
      '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
    )
    expect(primary().getByLabelText(/^Rede/)).toHaveValue('ethereum')
    expect(primary().getByLabelText(/^Nome ENS/)).toHaveValue('ana')
    expect(secondary().getByLabelText(/^Apelido da carteira/)).toHaveValue('Carteira Polygon')
    expect(secondary().getByLabelText(/^Rede/)).toHaveValue('polygon')
    expect(secondary().getByLabelText('Igual à carteira principal')).not.toBeChecked()
  })

  it('updates the primary wallet sending only the changed fields and keeps them after a reload', async () => {
    const user = userEvent.setup()
    await renderWallets('a')
    const bodies = recordBodies('PATCH')

    await fillWallet(primary(), { nickname: 'Cofre principal', walletType: 'coinbase' })
    await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

    expect(await screen.findByText('Carteira principal salva.')).toBeInTheDocument()
    expect(bodies).toEqual([{ nickname: 'Cofre principal', walletType: 'coinbase' }])
    const [saved] = await savedWallets('a')
    expect(saved).toMatchObject({ role: 'primary', nickname: 'Cofre principal' })
  })

  it('tells the user when there is nothing to save instead of calling the API', async () => {
    const user = userEvent.setup()
    await renderWallets('a')
    const requests = recordRequests()

    await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

    expect(await screen.findByText('Nenhuma alteração para salvar.')).toBeInTheDocument()
    expect(requests.filter((entry) => !entry.startsWith('GET'))).toEqual([])
  })

  it('shows client-side field errors bound by aria-describedby and sends nothing', async () => {
    const user = userEvent.setup()
    await renderWallets('a')
    const requests = recordRequests()

    await fillWallet(primary(), { address: '0x123', referralCode: '' })
    await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

    const address = primary().getByLabelText(/^Endereço da carteira/)
    expect(address).toHaveAttribute('aria-invalid', 'true')
    expect(address).toHaveAccessibleDescription('Endereço inválido para a rede selecionada.')
    expect(primary().getByLabelText(/^Código de indicação/)).toHaveAccessibleDescription(
      'Informe o código de indicação.',
    )
    expect(address).toHaveFocus()
    expect(requests.filter((entry) => entry.startsWith('PATCH'))).toEqual([])
    // O formulário da secundária continua intacto.
    expect(secondary().queryByText('Endereço inválido para a rede selecionada.')).toBeNull()
  })

  it('checks the address against the chosen network', async () => {
    const user = userEvent.setup()
    await renderWallets('a')

    await fillWallet(primary(), { network: 'solana' })
    await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

    expect(primary().getByLabelText(/^Endereço da carteira/)).toHaveAccessibleDescription(
      'Endereço inválido para a rede selecionada.',
    )

    await fillWallet(primary(), { address: SOLANA_ADDRESS })
    await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))
    expect(await screen.findByText('Carteira principal salva.')).toBeInTheDocument()
  })

  it('shows the deterministic server errors of the form-server-validation scenario', async () => {
    const user = userEvent.setup()
    await renderWallets('a')
    app.control.setScenarios(['form-server-validation'])

    await fillWallet(primary(), { nickname: 'Outro apelido' })
    await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

    await waitFor(() => {
      expect(primary().getByLabelText(/^Código de indicação/)).toHaveAccessibleDescription(
        'Código de indicação não reconhecido.',
      )
    })
    expect(primary().getByLabelText(/^Endereço da carteira/)).toHaveAccessibleDescription(
      'Endereço inválido para a rede selecionada.',
    )
    expect(primary().getByLabelText(/^Endereço da carteira/)).toHaveFocus()
  })

  it('shows the server error for an unknown referral code on the secondary wallet', async () => {
    const user = userEvent.setup()
    await renderWallets('a')

    await fillWallet(secondary(), { referralCode: 'NAO-EXISTE' })
    await user.click(secondary().getByRole('button', { name: 'Salvar carteira' }))

    await waitFor(() => {
      expect(secondary().getByLabelText(/^Código de indicação/)).toHaveAccessibleDescription(
        'Código de indicação não reconhecido.',
      )
    })
    expect(screen.queryByText('Carteira secundária salva.')).not.toBeInTheDocument()
  })

  it('refuses an address that already belongs to the other wallet', async () => {
    const user = userEvent.setup()
    await renderWallets('a')

    await fillWallet(secondary(), { address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3' })
    await user.click(secondary().getByRole('button', { name: 'Salvar carteira' }))

    await waitFor(() => {
      expect(secondary().getByLabelText(/^Endereço da carteira/)).toHaveAccessibleDescription(
        'Este endereço já está cadastrado em outra carteira.',
      )
    })
  })

  describe('secondary wallet', () => {
    it('starts empty for a user without a secondary and opens the form on "Adicionar"', async () => {
      const user = userEvent.setup()
      await renderWallets('b')

      expect(
        secondary().getByText('Você ainda não adicionou uma carteira secundária.'),
      ).toBeVisible()
      expect(secondary().queryByLabelText(/^Endereço da carteira/)).not.toBeInTheDocument()

      await user.click(secondary().getByRole('button', { name: 'Adicionar' }))
      await fillWallet(secondary(), {
        ...NEW_WALLET,
        network: 'solana',
        address: OTHER_SOLANA_ADDRESS,
      })
      await user.click(secondary().getByRole('button', { name: 'Salvar carteira' }))

      expect(await screen.findByText('Carteira secundária salva.')).toBeInTheDocument()
      const wallets = await savedWallets('b')
      expect(wallets.map((wallet) => wallet.role)).toEqual(['primary', 'secondary'])
      expect(wallets[1]).toMatchObject({
        nickname: 'Cofre',
        network: 'solana',
        sameAsPrimary: false,
      })
    })

    it('creates a secondary that mirrors the primary with "Igual à carteira principal"', async () => {
      const user = userEvent.setup()
      await renderWallets('b')
      const bodies = recordBodies('POST')

      await user.click(secondary().getByLabelText('Igual à carteira principal'))
      expect(secondary().queryByLabelText(/^Endereço da carteira/)).not.toBeInTheDocument()
      await user.click(secondary().getByRole('button', { name: 'Salvar carteira' }))

      expect(await screen.findByText('Carteira secundária salva.')).toBeInTheDocument()
      expect(bodies).toEqual([{ role: 'secondary', sameAsPrimary: true }])
      const wallets = await savedWallets('b')
      expect(wallets[1]).toMatchObject({ role: 'secondary', sameAsPrimary: true })
      expect(secondary().getByLabelText('Igual à carteira principal')).toBeChecked()
    })

    it('mirrors an existing secondary and later splits it again with every field', async () => {
      const user = userEvent.setup()
      await renderWallets('a')
      const bodies = recordBodies('PATCH')

      await user.click(secondary().getByLabelText('Igual à carteira principal'))
      await user.click(secondary().getByRole('button', { name: 'Salvar carteira' }))
      expect(await screen.findByText('Carteira secundária salva.')).toBeInTheDocument()
      expect(bodies).toEqual([{ sameAsPrimary: true }])

      await user.click(secondary().getByLabelText('Igual à carteira principal'))
      expect(secondary().getByLabelText(/^Apelido da carteira/)).toHaveValue('Carteira principal')
      await fillWallet(secondary(), {
        nickname: 'Separada',
        address: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
        referralCode: 'GREENMINT',
      })
      await user.click(secondary().getByRole('button', { name: 'Salvar carteira' }))

      await waitFor(() => {
        expect(bodies).toHaveLength(2)
      })
      expect(bodies[1]).toMatchObject({
        sameAsPrimary: false,
        nickname: 'Separada',
        address: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
        network: 'ethereum',
        walletType: 'metamask',
      })
      await waitFor(async () => {
        expect((await savedWallets('a'))[1]).toMatchObject({
          nickname: 'Separada',
          sameAsPrimary: false,
        })
      })
    })
  })

  describe('primary wallet rules', () => {
    it('blocks the secondary until a primary exists, then creates the primary once', async () => {
      const user = userEvent.setup()
      await renderWallets('nobody')

      expect(primary().getByLabelText(/^Endereço da carteira/)).toHaveValue('')
      expect(secondary().getByText('Cadastre a carteira principal primeiro.')).toBeVisible()
      expect(secondary().getByLabelText('Igual à carteira principal')).toBeDisabled()
      expect(secondary().getByRole('button', { name: 'Adicionar' })).toBeDisabled()
      const bodies = recordBodies('POST')

      await fillWallet(primary(), NEW_WALLET)
      await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

      expect(await screen.findByText('Carteira principal salva.')).toBeInTheDocument()
      expect(bodies).toEqual([expect.objectContaining({ role: 'primary', nickname: 'Cofre' })])
      await waitFor(() => {
        expect(secondary().getByRole('button', { name: 'Adicionar' })).toBeEnabled()
      })
      // Salvar de novo atualiza a mesma carteira (PATCH), nunca cria uma segunda principal.
      const requests = recordRequests()
      await fillWallet(primary(), { nickname: 'Cofre 2' })
      await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))
      await screen.findAllByText('Carteira principal salva.')
      expect(requests.filter((entry) => entry.startsWith('POST'))).toEqual([])
      expect((await savedWallets('b')).filter((wallet) => wallet.role === 'primary')).toHaveLength(
        1,
      )
    })

    it('explains the conflict when another tab already created the primary wallet', async () => {
      const user = userEvent.setup()
      await renderWallets('nobody')
      identity.loginAs('b')
      await createWallet(NEW_REQUEST)

      await fillWallet(primary(), {
        ...NEW_WALLET,
        address: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
      })
      await user.click(primary().getByRole('button', { name: 'Salvar carteira' }))

      expect(await primary().findByRole('alert')).toHaveTextContent(
        'Você já tem uma carteira neste papel. Atualize a página para editá-la.',
      )
    })

    it('rejects a second primary wallet on the API (one primary per user)', async () => {
      identity.loginAs('b')

      const error = await createWallet({
        ...NEW_REQUEST,
        network: 'solana',
        address: OTHER_SOLANA_ADDRESS,
      }).catch((caught: unknown) => caught)

      expect(isApiError(error) && error.code).toBe('WALLET_ROLE_TAKEN')
      expect((await fetchWallets()).items).toHaveLength(1)
    })
  })
})
