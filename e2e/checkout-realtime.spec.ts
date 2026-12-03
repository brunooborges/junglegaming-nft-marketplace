import type { Locator, Page } from '@playwright/test'
import {
  addGuestItem,
  ana,
  confirmButton,
  confirmPurchase,
  loginAndGo,
  open,
  userOrders,
} from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

/**
 * Tempo real durante o pagamento e a retomada de pedidos. Todo evento
 * nasce no servidor mock (`mock.patchNft`, `mock.settleOrder`, `mock.disconnectSockets`,
 * `mock.duplicateLast`, `window.__mock.emitEvent`) e chega pelo `socket.io-client` real do app; o
 * REST é o do MSW. O disparo é manual (o teste decide quando) e o pedido fica pendente por
 * `payment-pending-long` onde a liquidação precisa ser controlada. `<html data-realtime>` é o sinal
 * determinístico da conexão (evento antes de `connected` se perde). Roda em desktop, tablet e mobile.
 */

const NFT = 'nft_001'
const OPEN_EDITION = 'nft_001-open'
const BLOCK_RECONNECT_MS = 1500
const SETTLE_TIMEOUT_MS = 20_000
const LOAD_TIMEOUT_MS = 15_000
const RECEIPT_TITLE = 'Seus NFTs agora estão na sua carteira'

const toasts = (page: Page): Locator =>
  page.getByRole('region', { name: 'Notificações' }).locator('li[data-sonner-toast]')
const total = (page: Page): Locator => page.getByTestId('quote-total')
const changeAlert = (page: Page): Locator =>
  page.getByRole('alert').filter({ hasText: 'Os valores da compra mudaram' })
const acceptButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Aceitar novos valores' })

async function realtimeIs(page: Page, status: 'connected' | 'disconnected'): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-realtime', status)
}

/** Carrinho de visitante com 2 unidades, login da Ana e chegada ao pagamento já com o socket no ar. */
async function checkoutAsAna(page: Page, mock: MockControl): Promise<void> {
  await open(page, '/')
  await addGuestItem(page, mock, NFT, OPEN_EDITION, 2)
  await loginAndGo(page, ana, '/checkout')
  await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible({
    timeout: LOAD_TIMEOUT_MS,
  })
  await expect(total(page)).toHaveText('0.1642 ETH', { timeout: LOAD_TIMEOUT_MS })
  await realtimeIs(page, 'connected')
}

const pendingOrders = async (page: Page, mock: MockControl) =>
  (await userOrders(page, mock)).filter((order) => order.status === 'pending')

/** `order.updated` emitido pelo servidor mock (validado pelo contrato) para `userId`. */
async function emitOrderUpdated(
  page: Page,
  event: { userId: string; orderId: string; version: number; status: 'pending' | 'declined' },
): Promise<void> {
  await page.evaluate(async (input) => {
    const mock = (window as unknown as { __mock: { emitEvent: (e: unknown) => Promise<void> } })
      .__mock
    const now = new Date().toISOString()
    await mock.emitEvent({
      eventId: crypto.randomUUID(),
      type: 'order.updated',
      resource: { kind: 'order', id: input.orderId },
      version: input.version,
      occurredAt: now,
      userId: input.userId,
      payload: {
        status: input.status,
        updatedAt: now,
        declineReason: input.status === 'declined' ? 'insufficient_funds' : null,
        receipt: null,
      },
    })
  }, event)
}

test.describe('NFT change while on /checkout (item 9)', () => {
  test('a price change blocks the confirmation until the new quote is accepted', async ({
    page,
    mock,
  }) => {
    await checkoutAsAna(page, mock)
    await expect(confirmButton(page)).toBeEnabled()

    await mock.patchNft(NFT, [{ id: OPEN_EDITION, price: '0.1' }])

    // A interface informa a mudança e não deixa confirmar com a cotação antiga.
    await expect(changeAlert(page)).toContainText('mudou de 0.08 ETH para 0.10 ETH')
    await expect(confirmButton(page)).toBeDisabled()
    await expect(total(page)).toHaveText('0.2042 ETH')
    expect(await pendingOrders(page, mock)).toHaveLength(0)

    await acceptButton(page).click()

    await expect(changeAlert(page)).toHaveCount(0)
    await expect(confirmButton(page)).toBeEnabled()
    await confirmPurchase(page)
    await expect(page).toHaveURL(/\/orders\/ord_[^/]+$/)
    // Um único pedido, pela cotação aceita (2 × 0.10 + taxa de rede).
    const created = (await userOrders(page, mock)).filter((order) => order.total === '0.2042')
    expect(created).toHaveLength(1)
  })

  test('an availability change blocks the purchase and creates nothing', async ({ page, mock }) => {
    await checkoutAsAna(page, mock)
    await expect(confirmButton(page)).toBeEnabled()

    await mock.patchNft(NFT, [{ id: OPEN_EDITION, available: 1 }])

    await expect(changeAlert(page)).toContainText('restam 1')
    await expect(
      page.getByRole('alert').filter({ hasText: 'A quantidade está acima do' }),
    ).toBeVisible()
    await expect(confirmButton(page)).toBeDisabled()
    expect(await pendingOrders(page, mock)).toHaveLength(0)
  })

  test('duplicate and stale events do not re-prompt nor revert an accepted quote', async ({
    page,
    mock,
  }) => {
    await checkoutAsAna(page, mock)
    await mock.patchNft(NFT, [{ id: OPEN_EDITION, price: '0.1' }])
    await expect(changeAlert(page)).toContainText('mudou de 0.08 ETH para 0.10 ETH')
    await acceptButton(page).click()
    await expect(changeAlert(page)).toHaveCount(0)
    await expect(total(page)).toHaveText('0.2042 ETH')

    await mock.duplicateLast()
    await mock.staleNft(NFT)
    // Sentinela: a entrega segue a ordem de emissão; quando este chega, o duplicado e o antigo já passaram.
    await mock.patchNft(NFT, [{ id: OPEN_EDITION, price: '0.12' }])

    await expect(changeAlert(page)).toContainText('mudou de 0.10 ETH para 0.12 ETH')
    await expect(changeAlert(page)).not.toContainText('0.08')
    await expect(total(page)).toHaveText('0.2442 ETH')
    await expect(confirmButton(page)).toBeDisabled()
  })
})

test.describe('pending order, disconnect and resume (item 10)', () => {
  test.use({ scenarios: ['payment-pending-long'] })

  test('a settle during a socket drop is recovered once after reconnecting', async ({
    page,
    mock,
  }) => {
    test.setTimeout(90_000)
    await checkoutAsAna(page, mock)
    await confirmPurchase(page)
    await expect(page.getByRole('heading', { name: 'Aguardando confirmação' })).toBeVisible()
    await realtimeIs(page, 'connected')
    const [pending] = await pendingOrders(page, mock)
    expect(pending).toBeDefined()
    const orderId = pending?.id ?? ''
    const ordersBefore = await userOrders(page, mock)

    await mock.disconnectSockets(BLOCK_RECONNECT_MS)
    await realtimeIs(page, 'disconnected')
    await expect(page.getByText(/consultando o pedido a cada 3 segundos/)).toBeVisible()
    // O evento `order.updated` desta liquidação se perde: só o REST (reconexão ou polling) a revela.
    await mock.settleOrder(orderId, 'confirmed')

    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible({
      timeout: SETTLE_TIMEOUT_MS,
    })
    await realtimeIs(page, 'connected')

    // Duplicado e antigo depois do estado terminal: nada regride nem se reaplica.
    await mock.duplicateLast('order.updated')
    await emitOrderUpdated(page, { userId: ana.id, orderId, version: 1, status: 'pending' })
    // Sentinela privada: quando o aviso aparece, os dois eventos anteriores já foram processados.
    await emitOrderUpdated(page, {
      userId: ana.id,
      orderId: 'ord_sentinel',
      version: 2,
      status: 'declined',
    })
    await expect(toasts(page).filter({ hasText: 'Seu pedido foi recusado' })).toHaveCount(1)

    await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Aguardando confirmação' })).toHaveCount(0)
    const ordersAfter = await userOrders(page, mock)
    expect(ordersAfter).toHaveLength(ordersBefore.length)
    expect(ordersAfter.find((order) => order.id === orderId)?.status).toBe('confirmed')
    expect(ordersAfter.filter((order) => order.status === 'pending')).toHaveLength(0)
  })

  test('a reload after the order settled offline shows the terminal state, never a second purchase', async ({
    page,
    mock,
  }) => {
    await checkoutAsAna(page, mock)
    await confirmPurchase(page)
    await expect(page.getByRole('heading', { name: 'Aguardando confirmação' })).toBeVisible()
    const [pending] = await pendingOrders(page, mock)
    const orderId = pending?.id ?? ''
    const ordersBefore = await userOrders(page, mock)

    await mock.disconnectSockets(BLOCK_RECONNECT_MS)
    await realtimeIs(page, 'disconnected')
    await mock.settleOrder(orderId, 'declined', 'insufficient_funds')
    await page.reload()

    await expect(page.getByRole('heading', { name: 'Pedido recusado' })).toBeVisible()
    expect(page.url()).toContain(orderId)
    // Recusado é terminal: o pagamento volta ao carrinho preservado, sem pedido pendente nem novo.
    await open(page, '/checkout')
    await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    })
    const ordersAfter = await userOrders(page, mock)
    expect(ordersAfter).toHaveLength(ordersBefore.length)
    expect(ordersAfter.filter((order) => order.status === 'pending')).toHaveLength(0)
    expect(ordersAfter.find((order) => order.id === orderId)?.status).toBe('declined')
  })
})

test.describe('repeated clicks (item 7)', () => {
  test('a double click sends a single POST /orders request', async ({ page, mock }) => {
    await checkoutAsAna(page, mock)
    const submissions: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/orders') {
        submissions.push(request.url())
      }
    })

    await expect(confirmButton(page)).toBeEnabled()
    await confirmButton(page).dblclick()

    await expect(page).toHaveURL(/\/orders\/ord_[^/]+$/)
    expect(submissions).toHaveLength(1)
    const created = (await userOrders(page, mock)).filter((order) => order.total === '0.1642')
    expect(created).toHaveLength(1)
  })
})
