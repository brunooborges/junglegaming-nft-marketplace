import type { Page } from '@playwright/test'
import { PUBLIC_FIXTURES } from './fixtures/mock'
import {
  addGuestItem,
  ana,
  bia,
  confirmPurchase,
  loginAndGo,
  open,
  userOrders,
} from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

/**
 * Pedido e recibo (Passo 13): recibo só para pedido `confirmed` do dono, status para `pending`,
 * 403 para outro usuário, login para visitante, e o recibo não muda quando o catálogo muda.
 */

const RECEIPT_TITLE = 'Seus NFTs agora estão na sua carteira'
const SEEDED = PUBLIC_FIXTURES.orderIds.aConfirmed

async function pendingOrderOfAna(page: Page, mock: MockControl): Promise<string> {
  await open(page, '/')
  await addGuestItem(page, mock, 'nft_001', 'nft_001-open', 2)
  await loginAndGo(page, ana, '/checkout')
  await confirmPurchase(page)
  await expect(page).toHaveURL(/\/orders\/ord_[^/]+$/)
  const pending = (await userOrders(page, mock)).filter((order) => order.status === 'pending')
  expect(pending).toHaveLength(1)
  return pending[0]?.id ?? ''
}

test.describe('receipt', () => {
  test('shows the receipt of a confirmed order to its owner', async ({ page }) => {
    await loginAndGo(page, ana, '/')
    await page.goto(`/orders/${SEEDED}`)

    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible()
    await expect(page.getByTestId('tx-hash')).toHaveText(/^0x[0-9a-f]{64}$/)
    await expect(page.getByRole('link', { name: /Etherscan|explorador/i })).toHaveCount(0)
  })

  test('is not altered by catalog price changes after the purchase', async ({ page, mock }) => {
    await loginAndGo(page, ana, '/')
    await page.goto(`/orders/${SEEDED}`)
    await expect(page.getByTestId('tx-hash')).toBeVisible()
    const before = await page.getByRole('table').innerText()
    const order = (await userOrders(page, mock)).find((entry) => entry.id === SEEDED)
    const item = order?.items[0]
    expect(item).toBeDefined()
    await mock.patchNft(item?.nftId ?? '', [{ id: item?.editionId ?? '', price: '9.9' }])

    await page.reload()

    await expect(page.getByTestId('tx-hash')).toBeVisible()
    expect(await page.getByRole('table').innerText()).toBe(before)
  })

  test('renders as a dialog over the page on desktop and as a page on mobile', async ({ page }) => {
    await loginAndGo(page, ana, '/')
    await page.goto(`/orders/${SEEDED}`)

    const isDialog = (page.viewportSize()?.width ?? 0) >= 768
    await expect(page.getByRole('dialog')).toHaveCount(isDialog ? 1 : 0)
    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible()
  })
})

test.describe('access', () => {
  test('another user gets a permission screen with no order data', async ({ page }) => {
    await loginAndGo(page, bia, '/')
    await page.goto(`/orders/${SEEDED}`)

    await expect(
      page.getByRole('heading', { name: 'Você não tem permissão para ver este pedido' }),
    ).toBeVisible()
    await expect(page.getByTestId('tx-hash')).toHaveCount(0)
  })

  test('a guest is sent to the login with the redirect', async ({ page }) => {
    await page.goto(`/orders/${SEEDED}`)
    await expect(page).toHaveURL(new RegExp(`/login\\?redirect=%2Forders%2F${SEEDED}`))
  })

  test('an unknown order is a not-found page', async ({ page }) => {
    await loginAndGo(page, ana, '/')
    await page.goto('/orders/ord_inexistente')
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })
})

test.describe('pending order', () => {
  test.use({ scenarios: ['payment-pending-long'] })

  test('direct access shows the status, never a receipt, until it is confirmed', async ({
    page,
    mock,
  }) => {
    const id = await pendingOrderOfAna(page, mock)

    await page.goto(`/orders/${id}`)
    await expect(page.getByRole('heading', { name: 'Aguardando confirmação' })).toBeVisible()
    await expect(page.getByTestId('tx-hash')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toHaveCount(0)

    await mock.settleOrder(id, 'confirmed')

    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible({
      timeout: 10_000,
    })
    await expect(page.getByTestId('tx-hash')).toBeVisible()
  })
})
