import type { Locator, Page } from '@playwright/test'
import { ana, isMobile, loginThroughUi, open, userOrders } from './fixtures/flow'
import { expect, test } from './fixtures/mock'

/**
 * Jornada completa em UM teste: início → catálogo → detalhe → carrinho →
 * login exigido no pagamento → checkout → recibo confirmado. Nenhum passo usa a API para atalhar:
 * a API só confere o resultado. A confirmação vem da simulação do servidor mock (cenário padrão:
 * o pedido liquida sozinho depois de alguns segundos), não de um disparo do teste. Roda nos três
 * viewports (desktop 1440, tablet 768, mobile 390).
 */

const NFT_ID = 'nft_001'
const NFT_NAME = 'Aurora Cibernética'
const RECEIPT_TITLE = 'Seus NFTs agora estão na sua carteira'
const SETTLE_TIMEOUT_MS = 20_000

/** Subtotal do resumo (o total muda com a taxa da rede escolhida no pagamento; o subtotal não). */
const subtotal = (page: Page): Locator =>
  page.locator('dl:has([data-testid="quote-total"]) dt:text-is("Subtotal") + dd')

test('a visitor buys from the catalog and ends on a confirmed receipt', async ({ page, mock }) => {
  test.setTimeout(90_000)
  await open(page, '/')

  // Catálogo → detalhe: o cartão do NFT na rede da carteira da Ana (Ethereum).
  const card = page.getByRole('list', { name: 'NFTs do catálogo' }).getByRole('link', {
    name: new RegExp(`^${NFT_NAME},`),
  })
  await expect(card).toBeVisible()
  await card.click()
  await expect(page).toHaveURL(new RegExp(`/nft/${NFT_ID}$`))
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toBeVisible()
  await expect(title).toHaveText(NFT_NAME)
  await page
    .getByRole('radiogroup', { name: 'Edição' })
    .getByRole('radio', { name: 'ABERTA' })
    .click()

  // Detalhe → carrinho de visitante.
  const buy = page.getByRole('button', {
    name: isMobile(page) ? 'Comprar NFT' : 'Comprar',
    exact: true,
  })
  await expect(buy).toBeEnabled()
  await buy.click()
  await expect(page).toHaveURL(/\/cart$/)
  const lines = page.getByRole('list', { name: 'Itens do carrinho' }).getByRole('listitem')
  await expect(lines).toHaveCount(1)
  await expect(lines.first()).toContainText(NFT_NAME)
  await expect(subtotal(page)).not.toHaveText('—')
  const cartSubtotal = (await subtotal(page).textContent()) ?? ''

  // Carrinho → pagamento: o visitante é levado ao login e volta ao pagamento com o carrinho.
  await page.getByRole('link', { name: 'Conectar e finalizar' }).click()
  await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout/)
  await loginThroughUi(page, ana)
  await expect(page).toHaveURL(/\/checkout$/)
  await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible()
  await expect(subtotal(page)).toHaveText(cartSubtotal)
  await expect(page.getByTestId('quote-total')).not.toHaveText('—')
  await expect(page.getByRole('list', { name: 'Seus NFTs' })).toContainText(NFT_NAME)

  // Pagamento → pedido pendente → recibo confirmado pela simulação.
  const confirm = page.getByRole('button', { name: 'Confirmar compra' })
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(page).toHaveURL(/\/orders\/ord_[^/]+$/)
  const orderId = new URL(page.url()).pathname.split('/').at(-1) ?? ''
  await expect(page.getByRole('heading', { name: RECEIPT_TITLE })).toBeVisible({
    timeout: SETTLE_TIMEOUT_MS,
  })
  await expect(page.getByTestId('tx-hash')).toHaveText(/^0x[0-9a-f]{64}$/)
  await expect(page.getByRole('table')).toContainText(NFT_NAME)

  // Resultado no servidor: um único pedido novo, confirmado, e o carrinho esvaziado.
  const orders = await userOrders(page, mock)
  const created = orders.filter((order) => order.id === orderId)
  expect(created).toHaveLength(1)
  expect(created[0]?.status).toBe('confirmed')
  expect(created[0]?.items.map((item) => item.nftId)).toEqual([NFT_ID])
  expect(orders.filter((order) => order.status === 'pending')).toHaveLength(0)
  await open(page, '/cart')
  await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible()
})
