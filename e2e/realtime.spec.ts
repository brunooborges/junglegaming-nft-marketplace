import type { Locator, Page } from '@playwright/test'
import { expect, PUBLIC_FIXTURES, test, waitForMock } from './fixtures/mock'

/**
 * Camada de tempo real (Passo 10) no build de demo: o app usa o `socket.io-client` real contra o
 * servidor Socket.IO do MSW. Todo evento vem do servidor mock (`mock.*` e `window.__mock.emitEvent`),
 * nunca da UI. `<html data-realtime>` é o sinal determinístico de conexão: eventos emitidos antes de
 * `connected` se perderiam (sem buffer, contracts §6). Só o projeto desktop roda (playwright.config).
 */

const bia = PUBLIC_FIXTURES.users.b
const ana = PUBLIC_FIXTURES.users.a
const NFT = 'nft_001'
const FIRST_EDITION = 'nft_001-1of1'
const CHEAPEST = '0.01'
const SECOND_PRICE = '0.02'
const BLOCK_RECONNECT_MS = 1500

const toasts = (page: Page): Locator =>
  page.getByRole('region', { name: 'Notificações' }).locator('li[data-sonner-toast]')
const price = (page: Page, text: string): Locator =>
  page.locator('section[aria-labelledby="nft-titulo"]').getByText(text, { exact: true })

async function realtimeIs(page: Page, status: 'connected' | 'disconnected'): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-realtime', status)
}

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await waitForMock(page)
  await realtimeIs(page, 'connected')
}

/** Abre o detalhe e espera os DADOS (não só o socket): um evento antes do primeiro fetch não tem cópia para patchar. */
async function openNft(page: Page): Promise<void> {
  await open(page, `/nft/${NFT}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

async function dismissToasts(page: Page): Promise<void> {
  for (const button of await page.getByRole('button', { name: 'Fechar notificação' }).all()) {
    await button.click()
  }
  await expect(toasts(page)).toHaveCount(0)
}

/** Entra pelo diálogo de login (a rota abre sobre o marketplace) e volta para `redirect`. */
async function loginAsBia(page: Page, redirect: string): Promise<void> {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
  await waitForMock(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('E-mail').fill(bia.email)
  await dialog.getByLabel('Senha', { exact: true }).fill(bia.password)
  await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === redirect)
  await realtimeIs(page, 'connected')
}

/** `order.updated` terminal emitido pelo servidor mock para `userId` (validado pelo contrato). */
async function emitDeclinedOrder(page: Page, userId: string, orderId: string): Promise<void> {
  await page.evaluate(
    async ({ owner, id }) => {
      const mock = (
        window as unknown as { __mock: { emitEvent: (event: unknown) => Promise<void> } }
      ).__mock
      await mock.emitEvent({
        eventId: crypto.randomUUID(),
        type: 'order.updated',
        resource: { kind: 'order', id },
        version: 2,
        occurredAt: new Date().toISOString(),
        userId: owner,
        payload: {
          status: 'declined',
          updatedAt: new Date().toISOString(),
          declineReason: 'insufficient_funds',
          receipt: null,
        },
      })
    },
    { owner: userId, id: orderId },
  )
}

test.describe('NFT updates reach the viewed page', () => {
  test('a price change patches the page and is announced in the live region', async ({
    page,
    mock,
  }) => {
    await openNft(page)

    await mock.patchNft(NFT, [{ id: FIRST_EDITION, price: CHEAPEST }])

    await expect(price(page, `${CHEAPEST} ETH`)).toBeVisible()
    await expect(toasts(page)).toHaveCount(1)
    await expect(toasts(page).first()).toContainText(/O preço de ".+" mudou, agora a partir de/)
  })

  test('a duplicated and a stale event neither change the page nor toast again', async ({
    page,
    mock,
  }) => {
    await openNft(page)
    await mock.patchNft(NFT, [{ id: FIRST_EDITION, price: CHEAPEST }])
    await expect(toasts(page)).toHaveCount(1)
    await expect(price(page, `${CHEAPEST} ETH`)).toBeVisible()
    await dismissToasts(page)

    await mock.duplicateLast()
    await mock.staleNft(NFT)
    // Sentinela: a ordem de entrega é a de emissão, então quando este evento chega os dois já passaram.
    await mock.patchNft(NFT, [{ id: FIRST_EDITION, price: SECOND_PRICE }])

    await expect(price(page, `${SECOND_PRICE} ETH`)).toBeVisible()
    await expect(toasts(page)).toHaveCount(1)
    await expect(toasts(page).first()).toContainText(`${SECOND_PRICE} ETH`)
  })

  test('after a reconnect the page matches REST without announcing the missed change', async ({
    page,
    mock,
  }) => {
    await openNft(page)

    await mock.disconnectSockets(BLOCK_RECONNECT_MS)
    await realtimeIs(page, 'disconnected')
    // Durante a queda o evento se perde: só o refetch da reconexão mostra a mudança.
    await mock.patchNft(NFT, [{ id: FIRST_EDITION, price: CHEAPEST }])
    await expect(price(page, `${CHEAPEST} ETH`)).toHaveCount(0)

    await realtimeIs(page, 'connected')
    await expect(price(page, `${CHEAPEST} ETH`)).toBeVisible()
    await expect(toasts(page)).toHaveCount(0)
  })

  test('the home catalog card follows the same update', async ({ page, mock }) => {
    await open(page, '/')
    const card = page.getByRole('list', { name: 'NFTs do catálogo' }).getByRole('link').first()
    await expect(card).toBeVisible()
    const nftId = ((await card.getAttribute('href')) ?? '').split('/').at(-1) ?? ''
    const detail = await mock.fetchApi<{ editions: { id: string }[] }>(`/nfts/${nftId}`)
    const editionId = detail.body.editions[0]?.id ?? ''

    await mock.patchNft(nftId, [{ id: editionId, price: CHEAPEST }])

    await expect(card).toContainText(CHEAPEST)
  })
})

test.describe('private events', () => {
  test('are applied only for the signed-in owner, once', async ({ page }) => {
    await loginAsBia(page, `/nft/${NFT}`)

    await emitDeclinedOrder(page, bia.id, 'ord_bia_1')
    await expect(toasts(page)).toHaveCount(1)
    await expect(toasts(page).first()).toContainText('Seu pedido foi recusado: saldo insuficiente.')
    await dismissToasts(page)

    // Outro usuário nunca recebe: o servidor filtra a sala e o cliente confere de novo.
    await emitDeclinedOrder(page, ana.id, 'ord_ana_1')
    await emitDeclinedOrder(page, bia.id, 'ord_bia_2')

    await expect(toasts(page)).toHaveCount(1)
    await expect(toasts(page).first()).toContainText('Seu pedido foi recusado')
  })

  test('a duplicated private event does not toast twice', async ({ page, mock }) => {
    await loginAsBia(page, `/nft/${NFT}`)
    await emitDeclinedOrder(page, bia.id, 'ord_bia_1')
    await expect(toasts(page)).toHaveCount(1)
    await dismissToasts(page)

    await mock.duplicateLast('order.updated')
    // Sentinela: um evento novo do mesmo usuário chega depois do duplicado.
    await emitDeclinedOrder(page, bia.id, 'ord_bia_2')

    await expect(toasts(page)).toHaveCount(1)
  })

  test('a signed-out visitor receives no private event', async ({ page, mock }) => {
    await openNft(page)

    await emitDeclinedOrder(page, bia.id, 'ord_bia_1')
    // Sentinela: um evento público depois do privado; quando o aviso do NFT aparece, o privado já passou.
    await mock.patchNft(NFT, [{ id: FIRST_EDITION, price: CHEAPEST }])

    await expect(toasts(page)).toHaveCount(1)
    await expect(toasts(page).first()).toContainText('O preço de')
  })
})
