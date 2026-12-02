import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { ana, bearerHeaders, bia, isMobile, loginAndGo } from './fixtures/flow'
import { expect, test } from './fixtures/mock'

/**
 * Perfil e carteiras (Passo 14): erros de campo vindos do servidor, mudanças que sobrevivem ao
 * refresh, cabeçalho em dia com o perfil e a regra da carteira principal.
 */

/** PNG 8x8 válido gerado na hora: o codificador do mock (canvas) o reduz a 256x256 WebP. */
const AVATAR_PNG = PNG.sync.write(new PNG({ width: 8, height: 8, fill: true }))

const primary = (page: Page) => page.getByRole('region', { name: 'Carteira principal' })
const secondary = (page: Page) => page.getByRole('region', { name: 'Carteira secundária' })

/** Nome do usuário no cabeçalho (desktop) ou no menu (mobile). */
async function sessionName(page: Page): Promise<string> {
  if (!isMobile(page)) {
    const link = page.getByRole('banner').getByRole('link', { name: /Ana/ })
    return (await link.innerText()).trim()
  }
  await page.getByRole('button', { name: 'Abrir menu' }).click()
  const name = await page.getByRole('dialog').getByRole('link', { name: /Ana/ }).innerText()
  await page.keyboard.press('Escape')
  return name.trim()
}

test.describe('profile', () => {
  test.beforeEach(async ({ page }) => {
    await loginAndGo(page, ana, '/account/profile')
    await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible()
    await expect(page.getByLabel(/^Nome de exibição/)).toHaveValue('Ana Ribeiro')
  })

  test('requires a session', async ({ page }) => {
    await expect(page.getByRole('navigation', { name: 'Conta' })).toBeVisible()
    await page.evaluate(() => {
      localStorage.removeItem('kurio:session')
    })

    await page.goto('/account/profile')

    await expect(page).toHaveURL(/\/login\?redirect=%2Faccount%2Fprofile/)
  })

  test('shows field-level errors, from the client and from the server', async ({ page }) => {
    await page.getByLabel(/^Nome de exibição/).fill('')
    await page.getByLabel(/^Nome de usuário/).fill(bia.username)
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByLabel(/^Nome de exibição/)).toHaveAccessibleDescription(
      'Informe o nome de exibição.',
    )
    await expect(page.getByLabel(/^Nome de exibição/)).toBeFocused()

    await page.getByLabel(/^Nome de exibição/).fill('Ana Souza')
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByLabel(/^Nome de usuário/)).toHaveAccessibleDescription(
      'Este nome de usuário já está em uso.',
    )
  })

  test('keeps the changes after a refresh and updates the name in the header', async ({ page }) => {
    await page.getByLabel(/^Nome de exibição/).fill('Ana Souza')
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Perfil atualizado.')).toBeVisible()
    await expect.poll(() => sessionName(page)).toContain('Ana Souza')

    await page.reload()

    await expect(page.getByLabel(/^Nome de exibição/)).toHaveValue('Ana Souza')
  })

  test('uploads and removes the avatar, persisting it after a refresh', async ({ page }) => {
    await page
      .getByLabel('Arquivo do avatar')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: AVATAR_PNG })
    await expect(page.getByText('Avatar atualizado.')).toBeVisible()
    await expect(page.getByRole('img', { name: 'Avatar de Ana Ribeiro' })).toHaveAttribute(
      'src',
      /^data:image\/webp/,
    )

    await page.reload()
    await expect(page.getByRole('img', { name: 'Avatar de Ana Ribeiro' })).toBeVisible()

    await page.getByRole('button', { name: 'Remover avatar' }).click()
    await expect(page.getByText('Avatar removido.')).toBeVisible()
    await expect(page.getByRole('img', { name: 'Avatar de Ana Ribeiro' })).toHaveCount(0)
  })

  test('rejects a file of the wrong type before sending it', async ({ page }) => {
    await page
      .getByLabel('Arquivo do avatar')
      .setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: AVATAR_PNG })
    await expect(page.getByText('Use uma imagem PNG, JPEG ou WebP.')).toBeVisible()
  })

  test('changes the password with the server checking the current one', async ({ page }) => {
    await page.getByLabel(/^Senha atual/).fill('Errada@123')
    await page.getByLabel(/^Nova senha/).fill('Nova@12345')
    await page.getByLabel(/^Confirmar nova senha/).fill('Nova@12345')
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByLabel(/^Senha atual/)).toHaveAccessibleDescription(
      'Senha atual incorreta.',
    )

    await page.getByLabel(/^Senha atual/).fill(ana.password)
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Senha alterada.')).toBeVisible()
    await expect(page.getByLabel(/^Senha atual/)).toHaveValue('')
  })

  test('shows the server errors of the form-server-validation scenario', async ({ page, mock }) => {
    await mock.setScenarios(['form-server-validation'])
    await page.getByLabel(/^Apelido da carteira/).fill('Outro apelido')
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByLabel(/^Nome ENS/)).toHaveAccessibleDescription(
      'Use um nome ENS válido, como nome.eth.',
    )
  })
})

test.describe('wallets', () => {
  test.beforeEach(async ({ page }) => {
    await loginAndGo(page, ana, '/account/wallets')
    await expect(primary(page)).toBeVisible()
    await expect(primary(page).getByLabel(/^Apelido da carteira/)).toHaveValue('Carteira principal')
  })

  test('edits the primary wallet and keeps it after a refresh', async ({ page }) => {
    await primary(page)
      .getByLabel(/^Apelido da carteira/)
      .fill('Cofre principal')
    await primary(page).getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(page.getByText('Carteira principal salva.')).toBeVisible()

    await page.reload()

    await expect(primary(page).getByLabel(/^Apelido da carteira/)).toHaveValue('Cofre principal')
  })

  test('shows client and server field errors per wallet', async ({ page }) => {
    await primary(page)
      .getByLabel(/^Endereço da carteira/)
      .fill('0x123')
    await primary(page).getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(primary(page).getByLabel(/^Endereço da carteira/)).toHaveAccessibleDescription(
      'Endereço inválido para a rede selecionada.',
    )

    await secondary(page)
      .getByLabel(/^Código de indicação/)
      .fill('NAO-EXISTE')
    await secondary(page).getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(secondary(page).getByLabel(/^Código de indicação/)).toHaveAccessibleDescription(
      'Código de indicação não reconhecido.',
    )
  })

  test('mirrors the primary wallet on the secondary and persists it', async ({ page }) => {
    await secondary(page).getByLabel('Igual à carteira principal').check()
    await secondary(page).getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(page.getByText('Carteira secundária salva.')).toBeVisible()

    await page.reload()

    await expect(secondary(page).getByLabel('Igual à carteira principal')).toBeChecked()
  })

  test('keeps a single primary wallet per user', async ({ page, mock }) => {
    const headers = await bearerHeaders(page)
    const wallets = await mock.fetchApi<{ items: { role: string }[] }>('/me/wallets', { headers })
    expect(wallets.body.items.filter((wallet) => wallet.role === 'primary')).toHaveLength(1)

    const again = await mock.fetchApi<{ error: { code: string } }>('/me/wallets', {
      method: 'POST',
      headers,
      body: {
        role: 'primary',
        displayName: 'Ana Ribeiro',
        nickname: 'Outra',
        network: 'ethereum',
        profileName: 'Ana R.',
        address: '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2',
        walletType: 'metamask',
        referralCode: 'KURIO-2026',
        email: 'ana@kurio.test',
        ensName: 'ana.eth',
      },
    })

    expect([again.status, again.body.error.code]).toEqual([409, 'WALLET_ROLE_TAKEN'])
  })
})

test.describe('wallets of a user with only the primary', () => {
  test('adds the secondary wallet of a user that has only the primary', async ({ page }) => {
    await loginAndGo(page, bia, '/account/wallets')
    await expect(
      secondary(page).getByText('Você ainda não adicionou uma carteira secundária.'),
    ).toBeVisible()
    await secondary(page).getByRole('button', { name: 'Adicionar' }).click()
    await secondary(page)
      .getByLabel(/^Nome de exibição/)
      .fill('Beatriz Lima')
    await secondary(page)
      .getByLabel(/^Apelido da carteira/)
      .fill('Cofre')
    await secondary(page).getByLabel(/^Rede/).selectOption('ethereum')
    await secondary(page)
      .getByLabel(/^Nome do perfil/)
      .fill('Bia')
    await secondary(page)
      .getByLabel(/^Endereço da carteira/)
      .fill('0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2')
    await secondary(page)
      .getByLabel(/^Tipo de carteira/)
      .selectOption('metamask')
    await secondary(page)
      .getByLabel(/^Código de indicação/)
      .fill('GREENMINT')
    await secondary(page)
      .getByLabel(/^E-mail/)
      .fill(bia.email)
    await secondary(page)
      .getByLabel(/^Nome ENS/)
      .fill('bia')
    await secondary(page).getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(page.getByText('Carteira secundária salva.')).toBeVisible()

    await page.reload()

    await expect(secondary(page).getByLabel(/^Apelido da carteira/)).toHaveValue('Cofre')
  })
})
