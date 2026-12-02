import type { Locator, Page } from '@playwright/test'
import { expect, test, waitForMock } from './fixtures/mock'

/**
 * Painel de cenários do mock (Passo 15, S5-Q2): existe só no build de demonstração e fala com o
 * servidor mock apenas por HTTP (MOCK-1..3). Roda no build `pnpm build:demo`.
 */

const PANEL = 'Cenários do mock'

async function openPanel(page: Page) {
  await page.goto('/')
  await waitForMock(page)
  await page.getByRole('button', { name: PANEL }).click()
  const panel = page.getByRole('region', { name: PANEL })
  await expect(panel.getByRole('checkbox', { name: 'catalog-empty' })).toBeVisible()
  return panel
}

test('lists the scenarios, activates one by keyboard and the catalog reacts', async ({
  page,
  mock,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    'a lógica do painel não depende de viewport',
  )
  const panel = await openPanel(page)
  await expect(panel.getByText('Padrão (nenhum cenário ativo)')).toBeVisible()
  expect(await panel.getByRole('checkbox').count()).toBe((await mock.state()).available.length - 1)

  await panel.getByRole('checkbox', { name: 'catalog-empty' }).focus()
  await page.keyboard.press('Space')

  await expect(panel.getByText('Ativos: catalog-empty')).toBeVisible()
  expect((await mock.state()).scenarios).toEqual(['catalog-empty'])

  await page.reload()
  await waitForMock(page)
  await expect(page.getByRole('list', { name: 'NFTs do catálogo' })).toHaveCount(0)
  expect((await mock.state()).scenarios).toEqual(['catalog-empty'])
})

test('"Restaurar tudo" brings back the default scenario and the seed', async ({
  page,
  mock,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    'a lógica do painel não depende de viewport',
  )
  await mock.setScenarios(['slow', 'catalog-empty'])
  const panel = await openPanel(page)
  await expect(panel.getByRole('checkbox', { name: 'slow' })).toBeChecked()

  await panel.getByRole('button', { name: 'Restaurar tudo (padrão)' }).click()

  await expect(page.getByRole('list', { name: 'NFTs do catálogo' })).toBeVisible()
  await waitForMock(page)
  expect((await mock.state()).scenarios).toEqual([])
})

test('Escape collapses the panel and returns focus to its button', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    'a lógica do painel não depende de viewport',
  )
  const panel = await openPanel(page)
  await panel.getByRole('checkbox', { name: 'slow' }).focus()

  await page.keyboard.press('Escape')

  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: PANEL })).toBeFocused()
})

async function bottomOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('elemento sem caixa visível')
  return box.y + box.height
}

async function topOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('elemento sem caixa visível')
  return box.y
}

test('does not cover the mobile tab bar nor the buy bar', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'cobertura só se aplica ao layout mobile')
  const panel = await openPanel(page)
  const tabBar = page.getByRole('navigation', { name: 'Navegação rápida' })
  expect(await bottomOf(panel)).toBeLessThanOrEqual(await topOf(tabBar))

  await page.goto('/nft/nft_001')
  await waitForMock(page)
  await page.getByRole('button', { name: PANEL }).click()
  const buyBar = page.getByRole('region', { name: 'Comprar' })
  expect(await bottomOf(page.getByRole('region', { name: PANEL }))).toBeLessThanOrEqual(
    await topOf(buyBar),
  )
})
