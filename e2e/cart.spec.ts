import type { Page } from '@playwright/test'
import type { Cart, Quote } from '../src/contracts'
import { addGuestItem, bia, guestHeaders, loginAndGo, open } from './fixtures/flow'
import { expect, PUBLIC_FIXTURES, test, type MockControl } from './fixtures/mock'

/**
 * Carrinho (Passo 11) no build de demo: totais vindos da cotação do servidor, edição de quantidade
 * respeitando o estoque, cupom (válido, inválido, expirado), persistência após refresh, merge do
 * carrinho de visitante no login e aviso ao vivo de mudança de preço.
 */

const OPEN_EDITION = { nftId: 'nft_001', editionId: 'nft_001-open' } as const
const total = (page: Page) => page.getByTestId('quote-total')
const lines = (page: Page) =>
  page.getByRole('list', { name: 'Itens do carrinho' }).getByRole('listitem')

async function guestQuote(page: Page, mock: MockControl): Promise<Quote> {
  const response = await mock.fetchApi<Quote>('/quotes', {
    method: 'POST',
    body: {},
    headers: await guestHeaders(page),
  })
  expect(response.status).toBe(200)
  return response.body
}

async function guestCart(page: Page, mock: MockControl): Promise<Cart> {
  const response = await mock.fetchApi<Cart>('/cart', { headers: await guestHeaders(page) })
  return response.body
}

async function cartWith(page: Page, mock: MockControl, quantity: number): Promise<void> {
  await open(page, '/')
  await addGuestItem(page, mock, OPEN_EDITION.nftId, OPEN_EDITION.editionId, quantity)
  await open(page, '/cart')
}

test.describe('cart page', () => {
  test('shows the empty state', async ({ page }) => {
    await open(page, '/cart')
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible()
  })

  test('summary equals the API quote and survives a refresh', async ({ page, mock }) => {
    await cartWith(page, mock, 2)
    const quote = await guestQuote(page, mock)

    await expect(total(page)).toHaveText(`${quote.total} ETH`)
    await page.reload()
    await expect(total(page)).toHaveText(`${quote.total} ETH`)
    await expect(lines(page)).toHaveCount(1)
  })

  test('changes the quantity and removes the line; the header badge follows', async ({
    page,
    mock,
  }) => {
    await cartWith(page, mock, 1)
    await expect(total(page)).toHaveText('0.0842 ETH')

    await page.getByRole('button', { name: /Aumentar quantidade de/ }).click()
    await expect(total(page)).toHaveText('0.1642 ETH')
    expect((await guestCart(page, mock)).itemCount).toBe(2)
    // Attached, not visible: on mobile the cart screen has no header or tab bar (Figma 16:360).
    await expect(page.locator('a[aria-label="Carrinho, 2 itens"]').first()).toBeAttached()

    await page.getByRole('button', { name: /^Remover .* do carrinho$/ }).click()
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible()
    expect((await guestCart(page, mock)).items).toHaveLength(0)
  })

  test('stops at the stock limit of the edition', async ({ page, mock }) => {
    await open(page, '/')
    await addGuestItem(page, mock, 'nft_006', 'nft_006-1of10', 1)
    await open(page, '/cart')

    const plus = page.getByRole('button', { name: /Aumentar quantidade de/ })
    await plus.click()
    await expect(plus).toBeDisabled()
    expect((await guestCart(page, mock)).items[0]?.quantity).toBe(2)
  })
})

test.describe('coupon', () => {
  test('applies and removes a valid coupon with the discount from the API', async ({
    page,
    mock,
  }) => {
    await cartWith(page, mock, 10)
    await expect(total(page)).toHaveText('0.8042 ETH')

    await page.getByLabel('Código promocional').fill(PUBLIC_FIXTURES.coupons.percent)
    await page.getByRole('button', { name: 'Aplicar' }).click()
    await expect(total(page)).toHaveText('0.7242 ETH')
    expect((await guestQuote(page, mock)).discount).toBe('0.08')

    await page.reload()
    await expect(total(page)).toHaveText('0.7242 ETH')
    await page.getByRole('button', { name: 'Remover cupom' }).click()
    await expect(total(page)).toHaveText('0.8042 ETH')
  })

  for (const [name, code, message] of [
    [
      'invalid',
      PUBLIC_FIXTURES.coupons.invalid,
      'Cupom inválido. Confira o código e tente de novo.',
    ],
    ['expired', PUBLIC_FIXTURES.coupons.expired, 'Este cupom expirou.'],
  ] as const) {
    test(`shows the ${name} coupon error next to the field`, async ({ page, mock }) => {
      await cartWith(page, mock, 1)

      await page.getByLabel('Código promocional').fill(code)
      await page.getByRole('button', { name: 'Aplicar' }).click()

      await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
      await expect(total(page)).toHaveText('0.0842 ETH')
    })
  }
})

test.describe('login merge', () => {
  test('keeps the guest items on login and merges them with the user cart', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    await addGuestItem(page, mock, OPEN_EDITION.nftId, OPEN_EDITION.editionId, 1)

    await loginAndGo(page, bia, '/cart')

    // Bia já tinha `nft_006-1of10` no carrinho (seed); o item de visitante chega junto.
    await expect(lines(page)).toHaveCount(2)
    await page.reload()
    await expect(lines(page)).toHaveCount(2)
  })
})

test.describe('live changes', () => {
  test('a price change announces inline, updates the summary and refetches the quote', async ({
    page,
    mock,
  }) => {
    await cartWith(page, mock, 1)
    await expect(total(page)).toHaveText('0.0842 ETH')
    await expect(page.locator('html')).toHaveAttribute('data-realtime', 'connected')

    await mock.patchNft(OPEN_EDITION.nftId, [{ id: OPEN_EDITION.editionId, price: '0.1' }])

    const notices = page.getByTestId('cart-notices')
    await expect(notices).toContainText('mudou de 0.08 ETH para 0.10 ETH')
    await expect(notices).toHaveAttribute('aria-live', 'polite')
    await expect(total(page)).toHaveText('0.1042 ETH')
    const quote = await guestQuote(page, mock)
    await expect(total(page)).toHaveText(`${quote.total} ETH`)
  })
})
