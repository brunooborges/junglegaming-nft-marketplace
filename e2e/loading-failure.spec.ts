import type { Page } from '@playwright/test'
import { addGuestItem, ana, loginAndGo, open } from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

/**
 * Carregamento lento, falha e recuperação, complementando o catálogo
 * (catalog.spec.ts: `slow` e `flaky-then-ok`). Aqui: detalhe, carrinho e pagamento. A latência vem do
 * cenário `slow` (+2500 ms em todo GET e em POST /quotes) e a falha de `http-503`/`offline`; a
 * recuperação é feita pelo usuário (`Tentar novamente`) depois de o cenário sair, sem relógio real
 * além da latência do mock. Roda em desktop, tablet e mobile.
 */

const SLOW_LOAD_TIMEOUT_MS = 15_000

async function guestCartWith(page: Page, mock: MockControl): Promise<void> {
  await open(page, '/')
  await addGuestItem(page, mock, 'nft_001', 'nft_001-open', 1)
}

test.describe('slow responses', () => {
  test.use({ scenarios: ['slow'] })

  test('the NFT detail shows a skeleton first, then the content', async ({ page }) => {
    await page.goto('/nft/nft_001')

    const skeleton = page.getByRole('status', { name: 'Carregando NFT' }).first()
    await expect(skeleton).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)

    await expect(page.getByRole('heading', { level: 1, name: 'Aurora Cibernética' })).toBeVisible({
      timeout: SLOW_LOAD_TIMEOUT_MS,
    })
    await expect(page.getByRole('status', { name: 'Carregando NFT' })).toHaveCount(0)
    await expect(page.getByTestId('gallery-main')).toBeVisible()
  })

  test('the cart shows a skeleton, then the lines, and the summary is busy until the quote arrives', async ({
    page,
    mock,
  }) => {
    test.setTimeout(60_000)
    await guestCartWith(page, mock)
    await page.goto('/cart')

    await expect(page.getByRole('status', { name: 'Carregando carrinho' })).toBeVisible()
    const lines = page.getByRole('list', { name: 'Itens do carrinho' }).getByRole('listitem')
    await expect(lines).toHaveCount(1, { timeout: SLOW_LOAD_TIMEOUT_MS })
    await expect(page.getByRole('status', { name: 'Carregando carrinho' })).toHaveCount(0)

    // A cotação ainda está a caminho: o resumo não inventa valores e avisa que está ocupado.
    const total = page.getByTestId('quote-total')
    await expect(total).toHaveText('—')
    await expect(page.locator('dl[aria-busy="true"]')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Conectar e finalizar' })).toHaveCount(0)

    await expect(total).toHaveText('0.0842 ETH', { timeout: SLOW_LOAD_TIMEOUT_MS })
    await expect(page.locator('dl[aria-busy="true"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Conectar e finalizar' })).toBeVisible()
  })

  test('the checkout shows its loading state and a busy summary before the server quote', async ({
    page,
    mock,
  }) => {
    test.setTimeout(90_000)
    await guestCartWith(page, mock)
    await loginAndGo(page, ana, '/checkout')

    // Primeiro o esqueleto da página; depois o formulário com o resumo ainda sem a cotação do servidor.
    const loading = page.getByRole('status', { name: /^(Carregando pagamento|Calculando resumo)$/ })
    await expect(loading.first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Confirmar compra' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible({
      timeout: SLOW_LOAD_TIMEOUT_MS,
    })

    await expect(page.getByTestId('quote-total')).toHaveText('0.0842 ETH', {
      timeout: SLOW_LOAD_TIMEOUT_MS,
    })
    await expect(page.getByRole('status', { name: 'Calculando resumo' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Confirmar compra' })).toBeEnabled()
  })
})

test.describe('failures and recovery', () => {
  test.use({ scenarios: ['http-503'] })

  test('the NFT detail explains the failure and recovers with "Tentar novamente"', async ({
    page,
    mock,
  }) => {
    await page.goto('/nft/nft_001')

    // Depois das tentativas automáticas (503 com Retry-After) a falha aparece, com a ação de repetir.
    const alert = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar este NFT' })
    await expect(alert).toBeVisible({ timeout: SLOW_LOAD_TIMEOUT_MS })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)

    await mock.setScenarios([])
    await alert.getByRole('button', { name: 'Tentar novamente' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Aurora Cibernética' })).toBeVisible()
    await expect(alert).toHaveCount(0)
  })
})

test.describe('cart offline', () => {
  test('the cart explains the network failure and recovers with "Tentar novamente"', async ({
    page,
    mock,
  }) => {
    test.setTimeout(60_000)
    await guestCartWith(page, mock)
    await mock.setScenarios(['offline'])
    await page.goto('/cart')

    const alert = page
      .getByRole('alert')
      .filter({ hasText: 'Não foi possível carregar o carrinho' })
    await expect(alert).toBeVisible({ timeout: SLOW_LOAD_TIMEOUT_MS })
    await expect(page.getByRole('list', { name: 'Itens do carrinho' })).toHaveCount(0)

    await mock.setScenarios([])
    await alert.getByRole('button', { name: 'Tentar novamente' }).click()

    const lines = page.getByRole('list', { name: 'Itens do carrinho' }).getByRole('listitem')
    await expect(lines).toHaveCount(1)
    await expect(page.getByTestId('quote-total')).toHaveText('0.0842 ETH')
    await expect(alert).toHaveCount(0)
  })
})
