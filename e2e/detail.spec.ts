import type { Locator, Page } from '@playwright/test'
import type { Cart, NftDetail } from '../src/contracts'
import { expect, PUBLIC_FIXTURES, test, waitForMock, type MockControl } from './fixtures/mock'

const bia = PUBLIC_FIXTURES.users.b
const DESKTOP_MIN_WIDTH = 768

const isMobile = (page: Page): boolean => (page.viewportSize()?.width ?? 0) < DESKTOP_MIN_WIDTH

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await waitForMock(page)
}

async function apiNft(mock: MockControl, id: string): Promise<NftDetail> {
  const response = await mock.fetchApi<NftDetail>(`/nfts/${id}`)
  expect(response.status).toBe(200)
  return response.body
}

const buyButton = (page: Page): Locator =>
  page.getByRole('button', { name: isMobile(page) ? 'Comprar NFT' : 'Comprar', exact: true })
const favoriteButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Favoritar', exact: true })
const editions = (page: Page): Locator => page.getByRole('radiogroup', { name: 'Edição' })
const quantity = (page: Page): Locator => page.getByRole('status', { name: 'Quantidade' })
const toast = (page: Page, text: string | RegExp): Locator =>
  page.getByRole('region', { name: 'Notificações' }).getByText(text)

async function loginThroughUi(page: Page, redirect: string): Promise<void> {
  const scope = isMobile(page)
    ? page.locator('section[aria-labelledby="auth-titulo"]')
    : page.getByRole('dialog')
  await expect(scope).toBeVisible()
  await scope.getByLabel('E-mail').fill(bia.email)
  await scope.getByLabel('Senha', { exact: true }).fill(bia.password)
  await scope.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === redirect)
}

async function loginAsBia(page: Page, redirect: string): Promise<void> {
  await open(page, `/login?redirect=${encodeURIComponent(redirect)}`)
  await loginThroughUi(page, redirect)
}

async function guestCart(page: Page, mock: MockControl): Promise<Cart> {
  const guestId = await page.evaluate(() => localStorage.getItem('kurio:guestId'))
  const response = await mock.fetchApi<Cart>('/cart', {
    headers: { 'X-Guest-Id': guestId ?? '' },
  })
  expect(response.status).toBe(200)
  return response.body
}

test.describe('direct access and layout', () => {
  test('renders the NFT with gallery, editions, price and details', async ({ page, mock }) => {
    const nft = await apiNft(mock, 'nft_001')
    await open(page, '/nft/nft_001')

    await expect(page.getByRole('heading', { level: 1, name: nft.name })).toBeVisible()
    await expect(page.getByTestId('gallery-main')).toBeVisible()
    await expect(editions(page).getByRole('radio')).toHaveCount(4)
    await expect(page.getByText(nft.description)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Detalhes do NFT' })).toBeVisible()
    await expect(page).toHaveTitle(`${nft.name} · Kurio`)
  })

  test('has no horizontal overflow', async ({ page }) => {
    await open(page, '/nft/nft_001')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('mobile has the buy bar and no site chrome; wider screens keep header and footer', async ({
    page,
  }) => {
    await open(page, '/nft/nft_001')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    if (isMobile(page)) {
      await expect(page.getByRole('region', { name: 'Comprar' })).toBeVisible()
      await expect(page.getByRole('banner')).toBeHidden()
      await expect(page.getByRole('contentinfo')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Adicionar ao carrinho' })).toBeVisible()
    } else {
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('contentinfo')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Comprar' })).toHaveCount(0)
    }
  })

  test('an unknown id renders the not-found page', async ({ page }) => {
    await open(page, `/nft/${PUBLIC_FIXTURES.nfts.missing}`)

    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })

  test('related NFTs link to their own detail page', async ({ page }) => {
    await open(page, '/nft/nft_001')
    const related = page.getByRole('list', { name: /Mais desta coleção|Você também pode gostar/ })
    await expect(related.getByRole('link').first()).toBeVisible()

    await related.getByRole('link').first().click()

    await expect(page).toHaveURL(/\/nft\/nft_\d+$/)
    await expect(page).not.toHaveURL(/nft_001$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('catalog cards lead to the detail page', async ({ page }) => {
    await open(page, '/')
    await page.getByRole('list', { name: 'NFTs do catálogo' }).getByRole('link').first().click()

    await expect(page).toHaveURL(/\/nft\/nft_\d+$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })
})

test.describe('gallery, editions and quantity', () => {
  test('the gallery is operable by keyboard', async ({ page, mock }) => {
    const nft = await apiNft(mock, 'nft_002')
    expect(nft.images.length).toBeGreaterThan(1)
    await open(page, '/nft/nft_002')

    const group = page.getByRole('radiogroup', { name: 'Imagens do NFT' })
    const thumbs = group.getByRole('radio')
    await expect(thumbs).toHaveCount(nft.images.length)
    await expect(page.getByTestId('gallery-main')).toHaveAttribute('src', nft.images[0]?.src ?? '')

    await thumbs.first().focus()
    await page.keyboard.press('ArrowDown')

    await expect(thumbs.nth(1)).toBeChecked()
    await expect(thumbs.nth(1)).toBeFocused()
    await expect(page.getByTestId('gallery-main')).toHaveAttribute('src', nft.images[1]?.src ?? '')
  })

  test('a sold-out edition is disabled with a visible and accessible reason', async ({ page }) => {
    await open(page, `/nft/${PUBLIC_FIXTURES.nfts.soldOutEdition}`)

    const soldOut = editions(page).getByRole('radio', { name: '1/1', exact: true })
    await expect(soldOut).toBeDisabled()
    await expect(soldOut).toHaveAccessibleDescription('Esgotada')
    await expect(page.getByText('Esgotada', { exact: true })).toBeVisible()
  })

  test('the stepper is capped by the stock of the selected edition', async ({ page }) => {
    await open(page, `/nft/${PUBLIC_FIXTURES.nfts.limitedStock}`)
    await editions(page).getByRole('radio', { name: '1/10' }).click()

    const plus = page.getByRole('button', { name: 'Aumentar quantidade' })
    await plus.click()

    await expect(quantity(page)).toHaveText('2')
    await expect(plus).toBeDisabled()
    await expect(page.getByText('Estoque limitado a 2 unidades')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Diminuir quantidade' })).toBeEnabled()
  })

  test('an NFT with every edition sold out cannot be bought', async ({ page }) => {
    await open(page, `/nft/${PUBLIC_FIXTURES.nfts.soldOut}`)

    await expect(page.getByText('Esgotado', { exact: true })).toBeVisible()
    await expect(buyButton(page)).toBeDisabled()
  })
})

test.describe('cart', () => {
  test('adds the chosen edition and quantity to the real guest cart and announces it', async ({
    page,
    mock,
  }) => {
    const nft = await apiNft(mock, 'nft_001')
    await open(page, '/nft/nft_001')
    await editions(page).getByRole('radio', { name: '1/10' }).click()
    await page.getByRole('button', { name: 'Aumentar quantidade' }).click()
    await expect(quantity(page)).toHaveText('2')

    await buyButton(page).click()

    await expect(toast(page, `Adicionado ao carrinho: ${nft.name}, edição 1/10 × 2.`)).toBeVisible()
    const cart = await guestCart(page, mock)
    expect(cart.items).toMatchObject([
      { nftId: 'nft_001', editionId: 'nft_001-1of10', quantity: 2 },
    ])
  })

  test('explains a stock conflict and keeps the cart as it was', async ({ page, mock }) => {
    await open(page, `/nft/${PUBLIC_FIXTURES.nfts.limitedStock}`)
    await editions(page).getByRole('radio', { name: '1/10' }).click()
    const plus = page.getByRole('button', { name: 'Aumentar quantidade' })
    await plus.click()
    await buyButton(page).click()
    await expect(toast(page, /Adicionado ao carrinho/)).toBeVisible()

    await expect(page).toHaveURL(/\/cart$/)
    await expect(page.getByRole('heading', { name: 'Carrinho de NFTs' })).toBeAttached()
    await page.goBack()
    await editions(page).getByRole('radio', { name: '1/10' }).click()
    await plus.click()

    await buyButton(page).click()

    await expect(toast(page, /Você já tem 2 no carrinho/)).toBeVisible()
    const cart = await guestCart(page, mock)
    expect(cart.items[0]?.quantity).toBe(2)
  })
})

test.describe('favorites', () => {
  test('persist after a refresh for the authenticated user', async ({ page }) => {
    await loginAsBia(page, '/nft/nft_001')
    await expect(page).toHaveURL(/\/nft\/nft_001$/)
    await expect(favoriteButton(page)).toBeEnabled()
    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'false')

    await favoriteButton(page).click()

    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(toast(page, 'Adicionado aos favoritos.')).toBeVisible()

    await page.reload()
    await waitForMock(page)
    await expect(favoriteButton(page)).toBeEnabled()
    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'true')
  })

  test('toggling off removes the favorite and it stays removed after a refresh', async ({
    page,
  }) => {
    await loginAsBia(page, '/nft/nft_004')
    await expect(favoriteButton(page)).toBeEnabled()
    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'true')

    await favoriteButton(page).click()

    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(toast(page, 'Removido dos favoritos.')).toBeVisible()
    await page.reload()
    await waitForMock(page)
    await expect(favoriteButton(page)).toBeEnabled()
    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'false')
  })

  test('a guest is sent to login and the favorite is applied after signing in', async ({
    page,
  }) => {
    await open(page, '/nft/nft_001')
    await expect(favoriteButton(page)).toBeEnabled()

    await favoriteButton(page).click()

    await expect(page).toHaveURL(/\/login\?redirect=%2Fnft%2Fnft_001$/)
    await loginThroughUi(page, '/nft/nft_001')

    await expect(toast(page, 'Adicionado aos favoritos.')).toBeVisible()
    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'true')
  })

  test('cancelling the login discards the pending favorite', async ({ page }) => {
    test.skip(isMobile(page), 'o login mobile é uma página cheia, sem botão de fechar')
    await open(page, '/nft/nft_001')
    await favoriteButton(page).click()
    await expect(page.getByRole('dialog')).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(page).toHaveURL(/\/nft\/nft_001$/)
    await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => sessionStorage.getItem('kurio:intent'))).toBeNull()
  })

  test.describe('when the server fails (favorite-fail)', () => {
    test.use({ scenarios: ['favorite-fail'] })

    test('rolls back, announces the error and lets the user retry', async ({ page, mock }) => {
      await loginAsBia(page, '/nft/nft_001')
      await expect(favoriteButton(page)).toBeEnabled()

      await favoriteButton(page).click()

      await expect(toast(page, /Não foi possível adicionar aos favoritos/)).toBeVisible()
      await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'false')

      await mock.setScenarios([])
      await page.getByRole('button', { name: 'Tentar novamente' }).click()

      await expect(favoriteButton(page)).toHaveAttribute('aria-pressed', 'true')
      await expect(toast(page, 'Adicionado aos favoritos.')).toBeVisible()
    })
  })
})

async function trackLayoutShift(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const shifts = { total: 0 }
    Object.assign(window, { __layoutShift: shifts })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
        if (!shift.hadRecentInput) shifts.total += shift.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
  return () =>
    page.evaluate(
      () => (window as unknown as { __layoutShift: { total: number } }).__layoutShift.total,
    )
}

test.describe('layout stability while loading (slow)', () => {
  test.use({ scenarios: ['slow'] })

  test('the skeleton keeps the content footprint: CLS stays within 0.1', async ({ page }) => {
    test.setTimeout(60_000)
    const cls = await trackLayoutShift(page)

    await page.goto('/nft/nft_001')
    await expect(page.getByRole('status', { name: 'Carregando NFT' }).first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Aurora Cibernética' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('status', { name: 'Carregando NFT' })).toHaveCount(0)

    await expect(page.getByRole('heading', { name: 'Detalhes do NFT' })).toBeVisible()
    await expect(page.getByRole('status', { name: /^Carregando/ })).toHaveCount(0, {
      timeout: 15_000,
    })

    expect(await cls()).toBeLessThanOrEqual(0.1)
  })
})
