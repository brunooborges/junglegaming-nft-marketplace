import type { Page } from '@playwright/test'
import type { Cart, Order, OrderList } from '../../src/contracts'
import { expect, PUBLIC_FIXTURES, waitForMock, type MockControl } from './mock'

/** Etapas do fluxo de compra compartilhadas pelos specs de carrinho, checkout e pedido. */

const DESKTOP_MIN_WIDTH = 768
export const ana = PUBLIC_FIXTURES.users.a
export const bia = PUBLIC_FIXTURES.users.b

export const isMobile = (page: Page): boolean =>
  (page.viewportSize()?.width ?? 0) < DESKTOP_MIN_WIDTH

export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await waitForMock(page)
}

/** Entra pela tela de login (diálogo a partir de 768 px, página cheia abaixo); o `redirect` leva de volta. */
export async function loginThroughUi(
  page: Page,
  user: { email: string; password: string },
): Promise<void> {
  const scope = isMobile(page)
    ? page.locator('section[aria-labelledby="auth-titulo"]')
    : page.getByRole('dialog')
  await expect(scope).toBeVisible()
  await scope.getByLabel('E-mail').fill(user.email)
  await scope.getByLabel('Senha', { exact: true }).fill(user.password)
  await scope.getByRole('button', { name: 'Entrar', exact: true }).click()
}

export async function loginAndGo(
  page: Page,
  user: { email: string; password: string },
  redirect: string,
): Promise<void> {
  await open(page, `/login?redirect=${encodeURIComponent(redirect)}`)
  await loginThroughUi(page, user)
  await expect(page).toHaveURL((url) => url.pathname === redirect)
}

export async function guestHeaders(page: Page): Promise<Record<string, string>> {
  const guestId = await page.evaluate(() => localStorage.getItem('kurio:guestId'))
  return { 'X-Guest-Id': guestId ?? '' }
}

export async function bearerHeaders(page: Page): Promise<Record<string, string>> {
  const token = await page.evaluate(() => {
    const raw = localStorage.getItem('kurio:session')
    return raw === null ? '' : (JSON.parse(raw) as { token: string }).token
  })
  return { Authorization: `Bearer ${token}` }
}

/** Adiciona ao carrinho do visitante pela API do mock (o que o botão "Comprar" faz na tela). */
export async function addGuestItem(
  page: Page,
  mock: MockControl,
  nftId: string,
  editionId: string,
  quantity: number,
): Promise<Cart> {
  const response = await mock.fetchApi<Cart>('/cart/items', {
    method: 'POST',
    body: { nftId, editionId, quantity },
    headers: await guestHeaders(page),
  })
  expect(response.status, JSON.stringify(response.body)).toBe(200)
  return response.body
}

export async function userOrders(page: Page, mock: MockControl): Promise<Order[]> {
  const response = await mock.fetchApi<OrderList>('/orders', {
    headers: await bearerHeaders(page),
  })
  expect(response.status).toBe(200)
  return response.body.items
}

export const confirmButton = (page: Page) =>
  page.getByRole('button', { name: /^(Confirmar compra|Reconectar e confirmar compra)$/ })

/** Espera o checkout pronto (cotação do servidor carregada) e confirma a compra. */
export async function confirmPurchase(page: Page): Promise<void> {
  const button = confirmButton(page)
  await expect(button).toBeEnabled()
  await expect(page.getByTestId('quote-total')).not.toHaveText('—')
  await button.click()
}
