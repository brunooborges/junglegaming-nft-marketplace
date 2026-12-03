import type { Page } from '@playwright/test'
import { addGuestItem, ana, loginAndGo, open } from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

const SLOW_LOAD_TIMEOUT_MS = 15_000

const CLS_BUDGET = 0.1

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

    const total = page.getByTestId('quote-total')
    await expect(total).toHaveText('—')
    await expect(page.locator('dl[aria-busy="true"]')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Conectar e finalizar' })).toHaveCount(0)

    await expect(total).toHaveText('0.0842 ETH', { timeout: SLOW_LOAD_TIMEOUT_MS })
    await expect(page.locator('dl[aria-busy="true"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Conectar e finalizar' })).toBeVisible()
  })

  test('the cart reserves its final height: no layout shift when the content replaces the skeleton', async ({
    page,
    mock,
  }) => {
    test.setTimeout(60_000)
    await guestCartWith(page, mock)
    await page.addInitScript(() => {
      const shifts = { total: 0 }
      Object.assign(window, { __layoutShifts: shifts })
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
          if (!shift.hadRecentInput) shifts.total += shift.value
        }
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('/cart')

    await expect(page.getByRole('status', { name: 'Carregando carrinho' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Colecionadores também viram' })).toBeVisible({
      timeout: SLOW_LOAD_TIMEOUT_MS * 2,
    })
    await expect(page.getByTestId('quote-total')).toHaveText('0.0842 ETH', {
      timeout: SLOW_LOAD_TIMEOUT_MS,
    })

    const total = await page.evaluate(
      () => (window as unknown as { __layoutShifts: { total: number } }).__layoutShifts.total,
    )
    expect(total).toBeLessThanOrEqual(CLS_BUDGET)
  })

  test('the checkout shows its loading state and a busy summary before the server quote', async ({
    page,
    mock,
  }) => {
    test.setTimeout(90_000)
    await guestCartWith(page, mock)
    await loginAndGo(page, ana, '/checkout')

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
