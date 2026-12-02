import type { Page } from '@playwright/test'
import {
  addGuestItem,
  ana,
  confirmPurchase,
  loginAndGo,
  loginThroughUi,
  open,
  userOrders,
} from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

/**
 * Checkout (Passo 12) no build de demo: pedido idempotente, clique duplo, recuperação depois de refresh,
 * expiração de sessão no envio (mesma chave), cotação que muda, carteira recusada, pagamento recusado e
 * tempo esgotado depois da criação. Os cenários vêm do servidor mock.
 */

const OPEN_EDITION = { nftId: 'nft_001', editionId: 'nft_001-open' } as const
const RECEIPT_TITLE = 'Seus NFTs agora estão na sua carteira'

/** Carrinho de visitante com 2 unidades, login da Ana e chegada ao pagamento. */
async function checkoutAsAna(page: Page, mock: MockControl): Promise<void> {
  await open(page, '/')
  await addGuestItem(page, mock, OPEN_EDITION.nftId, OPEN_EDITION.editionId, 2)
  await loginAndGo(page, ana, '/checkout')
  await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible()
}

const onOrderPage = (page: Page) => expect(page).toHaveURL(/\/orders\/ord_[^/]+$/)

test.describe('happy path', () => {
  test('prefills the form, shows the server quote and creates the order, then the receipt', async ({
    page,
    mock,
  }) => {
    await checkoutAsAna(page, mock)
    await expect(page.getByLabel(/Nome de exibição/)).toHaveValue('Ana Ribeiro')
    await expect(page.getByLabel(/Endereço da carteira/)).toHaveAttribute('readonly', '')
    await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')

    await confirmPurchase(page)

    await onOrderPage(page)
    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible({
      timeout: 15_000,
    })
    const orders = await userOrders(page, mock)
    expect(orders.filter((order) => order.status === 'pending')).toHaveLength(0)
    expect(orders.find((order) => order.total === '0.1642')?.status).toBe('confirmed')
  })

  test('a double click creates exactly one order', async ({ page, mock }) => {
    await checkoutAsAna(page, mock)
    await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')
    const button = page.getByRole('button', { name: 'Confirmar compra' })
    await expect(button).toBeEnabled()

    await button.dblclick()

    await onOrderPage(page)
    const created = (await userOrders(page, mock)).filter((order) => order.total === '0.1642')
    expect(created).toHaveLength(1)
  })

  test('shows field errors and creates nothing while the form is invalid', async ({
    page,
    mock,
  }) => {
    await checkoutAsAna(page, mock)
    await page.getByLabel(/Nome ENS/).fill('')

    await page.getByRole('button', { name: 'Confirmar compra' }).click()

    await expect(page.getByLabel(/Nome ENS/)).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Informe o nome ENS.')).toBeVisible()
    expect(
      (await userOrders(page, mock)).filter((order) => order.status === 'pending'),
    ).toHaveLength(0)
  })
})

test.describe('recovery', () => {
  test.use({ scenarios: ['payment-pending-long'] })

  test('a refresh during pending keeps the same order and the checkout leads back to it', async ({
    page,
    mock,
  }) => {
    await checkoutAsAna(page, mock)
    await confirmPurchase(page)
    await onOrderPage(page)
    await expect(page.getByRole('heading', { name: 'Aguardando confirmação' })).toBeVisible()
    const url = page.url()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Aguardando confirmação' })).toBeVisible()
    expect(page.url()).toBe(url)

    // Voltar ao pagamento: as linhas estão travadas pelo pedido em andamento → vai ao mesmo pedido.
    await open(page, '/checkout')
    await expect(page).toHaveURL(url)
    const pending = (await userOrders(page, mock)).filter((order) => order.status === 'pending')
    expect(pending).toHaveLength(1)
    expect(url.endsWith(pending[0]?.id ?? 'x')).toBe(true)
  })
})

test.describe('failures', () => {
  test.describe('wallet-rejected', () => {
    test.use({ scenarios: ['wallet-rejected'] })

    test('explains the refusal, creates nothing and offers another attempt', async ({
      page,
      mock,
    }) => {
      await checkoutAsAna(page, mock)
      await confirmPurchase(page)

      await expect(page.getByText(/A conexão com a carteira foi recusada/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Tentar conectar novamente' })).toBeEnabled()
      expect(
        (await userOrders(page, mock)).filter((order) => order.status === 'pending'),
      ).toHaveLength(0)
    })
  })

  test.describe('payment-declined', () => {
    test.use({ scenarios: ['payment-declined'] })

    test('shows the recoverable error and keeps the cart intact', async ({ page, mock }) => {
      await checkoutAsAna(page, mock)
      await confirmPurchase(page)

      await expect(page.getByRole('heading', { name: 'Pedido recusado' })).toBeVisible({
        timeout: 15_000,
      })
      await expect(page.getByRole('alert').filter({ hasText: 'Saldo insuficiente' })).toBeVisible()
      await page.getByRole('link', { name: 'Voltar ao carrinho' }).click()
      await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')
      await expect(page.getByText('Em processamento')).toHaveCount(0)
    })
  })

  test.describe('price-changed', () => {
    test.use({ scenarios: ['price-changed'] })

    test('requires explicit re-confirmation with the differences, then creates one order', async ({
      page,
      mock,
    }) => {
      await checkoutAsAna(page, mock)
      await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')
      await confirmPurchase(page)

      await expect(page.getByText('Os valores da compra mudaram')).toBeVisible()
      await expect(page.getByText(/mudou de 0.08 ETH para 0.088 ETH/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Confirmar compra' })).toBeDisabled()
      expect(
        (await userOrders(page, mock)).filter((order) => order.status === 'pending'),
      ).toHaveLength(0)

      await page.getByRole('button', { name: 'Aceitar novos valores' }).click()
      await confirmPurchase(page)

      await onOrderPage(page)
      const created = (await userOrders(page, mock)).filter((order) => order.total === '0.1802')
      expect(created).toHaveLength(1)
    })
  })

  test.describe('timeout-after-create', () => {
    test.use({ scenarios: ['timeout-after-create'] })

    test('the retry reuses the key and recovers the same order (one order)', async ({
      page,
      mock,
    }) => {
      test.setTimeout(90_000)
      await checkoutAsAna(page, mock)
      await confirmPurchase(page)

      await expect(page).toHaveURL(/\/orders\/ord_[^/]+$/, { timeout: 30_000 })
      const created = (await userOrders(page, mock)).filter((order) => order.total === '0.1642')
      expect(created).toHaveLength(1)
    })
  })

  test.describe('session-expire-on-checkout', () => {
    test.use({ scenarios: ['session-expire-on-checkout'] })

    test('expiry on submit goes to login and resumes with the same key and the cart intact', async ({
      page,
      mock,
    }) => {
      await checkoutAsAna(page, mock)
      await confirmPurchase(page)

      await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout&reason=expired$/)
      await loginThroughUi(page, ana)

      await onOrderPage(page)
      const created = (await userOrders(page, mock)).filter((order) => order.total === '0.1642')
      expect(created).toHaveLength(1)
    })
  })
})
