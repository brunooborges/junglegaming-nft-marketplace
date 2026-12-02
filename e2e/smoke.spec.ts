import { expect, test } from '@playwright/test'

test('home page loads and shows the main heading', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page).toHaveTitle(/Kurio/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
})

test('skip link moves focus to the main content', async ({ page }) => {
  await page.goto('/')
  // The SPA renders after the script runs: pressing Tab earlier would find nothing to focus.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.keyboard.press('Tab')
  const skipLink = page.getByRole('link', { name: 'Pular para o conteúdo' })
  await expect(skipLink).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#conteudo$/)
})

test('unknown route renders the 404 page', async ({ page }) => {
  await page.goto('/rota-que-nao-existe')

  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeVisible()
  await expect(page).toHaveTitle('Página não encontrada · Kurio')

  await page.getByRole('main').getByRole('link', { name: 'Início' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page).toHaveTitle('Kurio · Marketplace de NFTs')
})

test('page has no horizontal overflow', async ({ page }) => {
  await page.goto('/rota-que-nao-existe')

  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
})
