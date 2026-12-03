import type { Locator, Page } from '@playwright/test'
import { addGuestItem, ana, bia, open, userOrders } from './fixtures/flow'
import { expect, test, type MockControl } from './fixtures/mock'

/**
 * Operação só por teclado: catálogo → detalhe → carrinho, foco preso e
 * devolvido em diálogos/drawers e validação de formulários (login e pagamento). Nenhum passo usa o
 * mouse: `Tab`, `Shift+Tab`, setas, `Space`, `Enter` e `Escape`. Os resultados são conferidos pela tela
 * e pelo REST do mock.
 */

const MAX_TABS = 150
const DIALOG_MIN_WIDTH = 768
const SHEET_MAX_WIDTH = 1023

const width = (page: Page): number => page.viewportSize()?.width ?? 0

const isFocused = (target: Locator): Promise<boolean> =>
  target.first().evaluate((element) => element === document.activeElement)

/** Só `outline` conta como anel de foco (sombra decorativa não é indicador). */
async function hasFocusRing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const element = document.activeElement
    if (element === null) return false
    const style = getComputedStyle(element)
    return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
  })
}

/** Avança com `Tab` até `target` receber o foco; falha com o último elemento focado se não chegar. */
async function tabTo(page: Page, target: Locator, direction: 'Tab' | 'Shift+Tab' = 'Tab') {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    await page.keyboard.press(direction)
    if (await isFocused(target)) return
  }
  const last = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))
  throw new Error(`Tab never reached the target; last focused: ${last ?? 'nothing'}`)
}

const insideDialog = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement?.closest('[role="dialog"]') != null)

async function expectFocusTrapped(page: Page, presses: number): Promise<void> {
  for (let press = 0; press < presses; press += 1) {
    await page.keyboard.press(press % 5 === 4 ? 'Shift+Tab' : 'Tab')
    expect(
      await insideDialog(page),
      `focus escaped the dialog at key press ${String(press + 1)}`,
    ).toBe(true)
  }
}

async function guestCartItems(page: Page, mock: MockControl) {
  const guestId = await page.evaluate(() => localStorage.getItem('kurio:guestId'))
  const response = await mock.fetchApi<{
    items: { nftId: string; editionId: string; quantity: number }[]
  }>('/cart', { headers: { 'X-Guest-Id': guestId ?? '' } })
  return response.body.items
}

test.describe('catalog to cart without a mouse', () => {
  test('Tab and Enter take a card to the detail, choose edition and quantity and add to the cart', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    const card = page
      .getByRole('list', { name: 'NFTs do catálogo' })
      .getByRole('link', { name: /^Aurora Cibernética,/ })
    await expect(card).toBeVisible()

    await tabTo(page, card)
    expect(await hasFocusRing(page), 'focus ring on the catalog card').toBe(true)
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/nft\/nft_001$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Aurora Cibernética' })).toBeVisible()

    // Edição: o grupo de rádio entra no Tab; as setas escolhem. Alvo: a edição aberta (a última).
    const editions = page.getByRole('radiogroup', { name: 'Edição' })
    await tabTo(page, editions.getByRole('radio', { checked: true }))
    expect(await hasFocusRing(page), 'focus ring on the edition group').toBe(true)
    const openEdition = editions.getByRole('radio', { name: 'ABERTA' })
    for (let step = 0; step < 4 && !(await isFocused(openEdition)); step += 1) {
      await page.keyboard.press('ArrowDown')
    }
    await expect(openEdition).toBeChecked()

    // Quantidade 2 pelo botão "+" com Enter, depois "Comprar" com Enter.
    const plus = page.getByRole('button', { name: 'Aumentar quantidade' })
    await tabTo(page, plus)
    expect(await hasFocusRing(page), 'focus ring on the stepper').toBe(true)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status', { name: 'Quantidade' })).toHaveText('2')
    const buy = page.getByRole('button', {
      name: width(page) < DIALOG_MIN_WIDTH ? 'Comprar NFT' : 'Comprar',
      exact: true,
    })
    await tabTo(page, buy)
    expect(await hasFocusRing(page), 'focus ring on the buy button').toBe(true)
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/cart$/)
    expect(await guestCartItems(page, mock)).toMatchObject([
      { nftId: 'nft_001', editionId: 'nft_001-open', quantity: 2 },
    ])
  })

  test('quantity and removal in the cart work with Enter and Space', async ({ page, mock }) => {
    await open(page, '/')
    await addGuestItem(page, mock, 'nft_001', 'nft_001-open', 1)
    await open(page, '/cart')
    const plus = page.getByRole('button', { name: /Aumentar quantidade de/ })
    await expect(plus).toBeVisible()

    await tabTo(page, plus)
    await page.keyboard.press('Space')
    await expect(page.getByTestId('quote-total')).toHaveText('0.1642 ETH')
    expect((await guestCartItems(page, mock))[0]?.quantity).toBe(2)

    await tabTo(page, page.getByRole('button', { name: /^Remover .* do carrinho$/ }))
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible()
    expect(await guestCartItems(page, mock)).toHaveLength(0)
  })
})

test.describe('dialogs and drawers: focus trap and return', () => {
  test('the filters drawer traps focus, a checkbox takes Space and Escape returns focus', async ({
    page,
  }) => {
    test.skip(width(page) > SHEET_MAX_WIDTH, 'No desktop os filtros são uma barra lateral')
    await open(page, '/')
    const trigger = page.getByRole('button', { name: 'Filtros' })
    await tabTo(page, trigger)
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog', { name: 'Filtros' })
    await expect(dialog).toBeVisible()
    expect(await insideDialog(page), 'focus moved into the drawer on open').toBe(true)
    await expectFocusTrapped(page, 30)

    const checkbox = dialog.getByRole('checkbox').first()
    await tabTo(page, checkbox)
    await page.keyboard.press('Space')
    await expect(checkbox).toBeChecked()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test('the login dialog opens from the header, traps focus and Escape hands focus to the main content', async ({
    page,
  }) => {
    test.skip(width(page) < DIALOG_MIN_WIDTH, 'No mobile o login é uma página cheia, sem diálogo')
    await open(page, '/')
    const entrar = page.getByRole('banner').getByRole('link', { name: 'Entrar', exact: true })
    await tabTo(page, entrar)
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('E-mail')).toBeFocused()
    await expectFocusTrapped(page, 25)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    // O login é uma rota: ao fechar, o anunciador de rota leva o foco ao conteúdo principal (não fica
    // perdido no `body`). Os drawers do Radix (filtros, menu) devolvem o foco ao próprio gatilho.
    await expect(page.locator('#conteudo')).toBeFocused()
  })
})

test.describe('form validation by keyboard', () => {
  test('login: Enter on an empty form focuses the first invalid field and links its message', async ({
    page,
  }) => {
    await open(page, '/login')
    const scope =
      width(page) >= DIALOG_MIN_WIDTH
        ? page.getByRole('dialog')
        : page.locator('section[aria-labelledby="auth-titulo"]')
    const email = scope.getByLabel('E-mail')
    const password = scope.getByLabel('Senha', { exact: true })
    await expect(scope).toBeVisible()
    await tabTo(page, email)

    await page.keyboard.press('Enter')

    await expect(email).toBeFocused()
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveAccessibleDescription('Informe seu e-mail.')
    await page.keyboard.type(bia.email)
    await expect(email).not.toHaveAttribute('aria-invalid', 'true')

    await page.keyboard.press('Enter')
    await expect(password).toBeFocused()
    await expect(password).toHaveAttribute('aria-invalid', 'true')
    await expect(password).toHaveAccessibleDescription(/Informe sua senha/)

    await page.keyboard.type(bia.password)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL((url) => url.pathname === '/')
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('kurio:session') !== null))
      .toBe(true)
  })

  test('checkout: the confirm button validates, focuses the first invalid field and Tab reaches the message', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    await addGuestItem(page, mock, 'nft_001', 'nft_001-open', 1)
    await open(page, `/login?redirect=${encodeURIComponent('/checkout')}`)
    const scope =
      width(page) >= DIALOG_MIN_WIDTH
        ? page.getByRole('dialog')
        : page.locator('section[aria-labelledby="auth-titulo"]')
    await scope.getByLabel('E-mail').fill(ana.email)
    await scope.getByLabel('Senha', { exact: true }).fill(ana.password)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible({
      timeout: 15_000,
    })

    const ens = page.getByLabel(/Nome ENS/)
    await ens.focus()
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Backspace')
    const confirm = page.getByRole('button', { name: 'Confirmar compra' })
    await expect(page.getByTestId('quote-total')).not.toHaveText('—')
    await tabTo(page, confirm)
    await page.keyboard.press('Enter')

    await expect(ens).toBeFocused()
    await expect(ens).toHaveAttribute('aria-invalid', 'true')
    await expect(ens).toHaveAccessibleDescription('Informe o nome ENS.')
    await expect(
      page.getByRole('alert').filter({ hasText: /Há 1 campo para corrigir/ }),
    ).toBeVisible()
    expect(
      (await userOrders(page, mock)).filter((order) => order.status === 'pending'),
    ).toHaveLength(0)
  })
})
