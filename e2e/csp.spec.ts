import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { ana, loginThroughUi } from './fixtures/flow'
import { waitForMock } from './fixtures/mock'

interface HeaderRule {
  source: string
  headers: { key: string; value: string }[]
}

function cspFromVercelConfig(): string {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: HeaderRule[] }
  const all = config.headers.find((rule) => rule.source === '/(.*)')
  const csp = all?.headers.find((header) => header.key === 'Content-Security-Policy')
  if (!csp) throw new Error('vercel.json sem Content-Security-Policy')
  return csp.value
}

test('the production CSP raises no violation across home, login and an NFT detail', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'a política não depende do viewport')
  const csp = cspFromVercelConfig()
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.addInitScript(() => {
    const violations: string[] = []
    Object.assign(window, { __cspViolations: violations })
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`)
    })
  })
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue()
    const response = await route.fetch()
    return route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': csp },
    })
  })

  const response = await page.goto('/')
  expect(await response?.headerValue('content-security-policy')).toBe(csp)
  await waitForMock(page)
  await expect(
    page.getByRole('list', { name: 'NFTs do catálogo' }).getByRole('listitem'),
  ).toHaveCount(12)

  await page.getByRole('banner').getByRole('link', { name: 'Entrar', exact: true }).click()
  await loginThroughUi(page, ana)
  await expect(page.getByRole('banner').getByRole('link', { name: /Ana/ })).toBeVisible()

  await page.getByRole('list', { name: 'NFTs do catálogo' }).getByRole('link').first().click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Detalhes do NFT' })).toBeVisible()

  const violations = await page.evaluate(
    () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
  )
  expect(violations).toEqual([])
  expect(consoleErrors.filter((text) => /content security policy|refused to/i.test(text))).toEqual(
    [],
  )
})
