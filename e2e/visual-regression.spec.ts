import type { Page } from '@playwright/test'
import { addGuestItem, ana, loginAndGo, open } from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

/**
 * Regressão visual: início, detalhe, carrinho e pagamento, em desktop (1440) e mobile
 * (390), contra baselines versionadas em `e2e/visual-regression.spec.ts-snapshots/`
 * (`<tela>-<projeto>-<plataforma>.png`). Atualizar de propósito: `pnpm test:e2e:update -- visual-regression`.
 * É diferente de `e2e/visual/` (comparação com o Figma, fora da suíte).
 *
 * Estabilidade: seed fixa (o fixture reinicia o mock a cada teste), cenário padrão, relógio fixo
 * (`page.clock.install`, sem pausar: pausar congelaria o atraso do MSW), `reducedMotion: 'reduce'`,
 * animações e cursor desligados pelo `toHaveScreenshot`, painel de desenvolvimento escondido, fontes e
 * imagens carregadas antes de cada captura. Nenhuma região é mascarada.
 */

const FROZEN_TIME = new Date('2026-06-01T12:00:00.000Z')
const DEV_PANEL_KEY = 'kurio-dev-panel'
const NFT = 'nft_001'
const OPEN_EDITION = 'nft_001-open'
const SCREENSHOT = { fullPage: true, animations: 'disabled', caret: 'hide', scale: 'css' } as const

test.use({ reducedMotion: 'reduce', deviceScaleFactor: 1 })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'tablet', 'Regressão visual só em desktop e mobile')
  await page.clock.install({ time: FROZEN_TIME })
  await page.addInitScript((key) => {
    window.localStorage.setItem(key, 'hidden')
  }, DEV_PANEL_KEY)
})

/** Rola a página inteira (dispara imagens `lazy`), espera fontes e imagens e volta ao topo. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    const step = Math.max(window.innerHeight / 2, 200)
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' })
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images].every((image) => image.complete && image.naturalWidth > 0),
      ),
    )
    .toBe(true)
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())))
  await expect(page.getByRole('status', { name: /^(Carregando|Calculando)/ })).toHaveCount(0)
}

async function guestWithCart(page: Page, mock: MockControl): Promise<void> {
  await open(page, '/')
  await addGuestItem(page, mock, NFT, OPEN_EDITION, 2)
}

test('home', async ({ page }) => {
  await open(page, '/')
  await expect(
    page.getByRole('list', { name: 'NFTs do catálogo' }).getByRole('listitem'),
  ).toHaveCount(12)
  await settle(page)

  await expect(page).toHaveScreenshot('home.png', SCREENSHOT)
})

test('nft detail', async ({ page }) => {
  await open(page, `/nft/${NFT}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Aurora Cibernética' })).toBeVisible()
  await settle(page)

  await expect(page).toHaveScreenshot('detail.png', SCREENSHOT)
})

test('cart', async ({ page, mock }) => {
  await guestWithCart(page, mock)
  await open(page, '/cart')
  await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')
  await settle(page)

  await expect(page).toHaveScreenshot('cart.png', SCREENSHOT)
})

test('checkout', async ({ page, mock }) => {
  await guestWithCart(page, mock)
  await loginAndGo(page, ana, '/checkout')
  await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible()
  await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')
  await expect(page.getByLabel(/Nome de exibição/)).toHaveValue('Ana Ribeiro')
  await settle(page)

  await expect(page).toHaveScreenshot('checkout.png', SCREENSHOT)
})
