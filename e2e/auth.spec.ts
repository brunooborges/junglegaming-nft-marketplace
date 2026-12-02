import type { Locator, Page } from '@playwright/test'
import { expect, PUBLIC_FIXTURES, test } from './fixtures/mock'

/**
 * Autenticação e ciclo da sessão (Passo 7) no build de demo: diálogo no desktop/tablet (>= 768 px) e
 * página cheia no mobile; login, cadastro, refresh, logout, expiração e merge do carrinho.
 */

const ana = PUBLIC_FIXTURES.users.a
const bia = PUBLIC_FIXTURES.users.b
const DIALOG_MIN_WIDTH = 768
/** Rascunho de checkout válido (Passo 12): o que a página lê; um valor fora do schema seria descartado. */
const VALID_DRAFT = JSON.stringify({
  version: 1,
  form: {
    displayName: '',
    username: '',
    profileName: '',
    email: '',
    ensName: '',
    referralCode: '',
    note: '',
    network: '',
    address: '',
    secondaryEnsOrAddress: '',
    walletType: '',
  },
  walletId: null,
  useOther: false,
  attempt: null,
})
const EDITION = { nftId: 'nft_001', editionId: 'nft_001-1of10', quantity: 1 }

interface StoredSession {
  token: string
  userId: string
  expiresAt: string
}

const isDialogViewport = (page: Page): boolean =>
  (page.viewportSize()?.width ?? 0) >= DIALOG_MIN_WIDTH

/** Onde ficam os campos: o diálogo (desktop/tablet) ou a seção da página cheia (mobile). */
function authScope(page: Page): Locator {
  return isDialogViewport(page)
    ? page.getByRole('dialog')
    : page.locator('section[aria-labelledby="auth-titulo"]')
}

const readSession = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem('kurio:session')
    return raw === null ? null : (JSON.parse(raw) as StoredSession)
  })

const readGuestId = (page: Page) => page.evaluate(() => localStorage.getItem('kurio:guestId'))

async function openAuth(page: Page, path: string): Promise<Locator> {
  await page.goto(path)
  const scope = authScope(page)
  await expect(scope).toBeVisible()
  return scope
}

async function fillLogin(scope: Locator, email: string, password: string): Promise<void> {
  await scope.getByLabel('E-mail').fill(email)
  await scope.getByLabel('Senha', { exact: true }).fill(password)
  await scope.getByRole('button', { name: 'Entrar', exact: true }).click()
}

async function loginAs(page: Page, user: { email: string; password: string }, redirect?: string) {
  const target =
    redirect === undefined ? '/login' : `/login?redirect=${encodeURIComponent(redirect)}`
  const scope = await openAuth(page, target)
  await fillLogin(scope, user.email, user.password)
}

async function logout(page: Page): Promise<void> {
  if (isDialogViewport(page)) {
    await page.getByRole('button', { name: 'Sair' }).click()
  } else {
    await page.getByRole('button', { name: 'Abrir menu' }).click()
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Sair' }).click()
  }
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => readSession(page)).toBeNull()
}

async function bearer(page: Page): Promise<Record<string, string>> {
  const session = await readSession(page)
  if (session === null) throw new Error('sem sessão guardada')
  return { Authorization: `Bearer ${session.token}` }
}

test.describe('surface by viewport', () => {
  test('desktop/tablet: dialog over the home page, focus trapped, Esc closes', async ({ page }) => {
    test.skip(!isDialogViewport(page), 'só vale a partir de 768 px')

    const dialog = await openAuth(page, '/login')

    await expect(
      page.getByRole('heading', { name: 'Marketplace de NFTs', includeHidden: true }),
    ).toBeAttached()
    await expect(dialog.getByLabel('E-mail')).toBeFocused()
    for (let presses = 0; presses < 15; presses += 1) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      )
      expect(inside).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/\/$/)
  })

  test('mobile: full page without site header, footer or tab bar', async ({ page }) => {
    test.skip(isDialogViewport(page), 'só vale abaixo de 768 px')

    const section = await openAuth(page, '/register')

    await expect(
      section.getByRole('heading', { name: 'Criar perfil de colecionador' }),
    ).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('banner')).toBeHidden()
    await expect(page.getByRole('contentinfo')).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Navegação rápida' })).toBeHidden()
    await expect(section.getByText('Login social indisponível nesta demonstração.')).toBeVisible()
  })

  test('social buttons keep the 13px Figma label and stay disabled', async ({ page }) => {
    const scope = await openAuth(page, '/login')

    await expect(scope.getByText('Ou continue com')).toHaveCSS('font-size', '13px')
    for (const name of ['Continuar com Google', 'Continuar com Facebook']) {
      const button = scope.getByRole('button', { name })
      await expect(button).toBeDisabled()
      await expect(button).toHaveCSS('font-size', '13px')
    }
  })

  test('alternates between login and register keeping the redirect', async ({ page }) => {
    const scope = await openAuth(page, '/login?redirect=%2Fcart')

    await scope.getByRole('link', { name: /^(Criar conta|Crie uma conta)$/ }).click()

    await expect(page).toHaveURL(/\/register\?redirect=%2Fcart$/)
    await expect(authScope(page)).toBeVisible()
    if (isDialogViewport(page)) {
      const inside = await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      )
      expect(inside).toBe(true)
    }
  })
})

test.describe('login', () => {
  test('stores the session and shows the user in the header', async ({ page }) => {
    await loginAs(page, ana)

    await expect(page).toHaveURL(/\/$/)
    await expect.poll(async () => (await readSession(page))?.userId).toBe(ana.id)
    if (isDialogViewport(page)) {
      await expect(page.getByText(ana.displayName)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible()
    }
  })

  test('returns to the redirect after logging in', async ({ page }) => {
    await loginAs(page, ana, '/checkout')

    await expect(page).toHaveURL(/\/checkout$/)
    await expect(page.getByRole('heading', { name: 'Pagamento' })).toBeVisible()
  })

  test('wrong password shows an alert and stays on the login screen', async ({ page }) => {
    const scope = await openAuth(page, '/login')

    await fillLogin(scope, ana.email, 'errada123')

    await expect(scope.getByText('E-mail ou senha incorretos.')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
    expect(await readSession(page)).toBeNull()
  })

  test('a guest on /checkout is sent to login with the redirect', async ({ page }) => {
    await page.goto('/checkout')

    await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout$/)
    await expect(authScope(page)).toBeVisible()
  })

  test('an authenticated user visiting /login is sent away', async ({ page }) => {
    await loginAs(page, ana)
    await expect.poll(async () => (await readSession(page))?.userId).toBe(ana.id)

    await page.goto('/login?redirect=%2Fcheckout')

    await expect(page).toHaveURL(/\/checkout$/)
  })
})

test.describe('register', () => {
  test('validates the fields before sending', async ({ page }) => {
    const scope = await openAuth(page, '/register')

    await scope.getByRole('button', { name: /^(Criar conta|Criar perfil)$/ }).click()

    await expect(scope.getByLabel('Nome de usuário')).toHaveAttribute('aria-invalid', 'true')
    await expect(scope.getByLabel('Nome de usuário')).toBeFocused()
    await expect(scope.getByText('Informe seu e-mail.')).toBeVisible()
    await expect(scope.getByText('Confirme sua senha.')).toBeVisible()
  })

  test('answers 409 with the field that clashed', async ({ page }) => {
    const scope = await openAuth(page, '/register')
    await scope.getByLabel('Nome de usuário').fill(ana.username)
    await scope.getByLabel('E-mail').fill(ana.email)
    await scope.getByLabel('Senha', { exact: true }).fill('Carlos2026x')
    await scope.getByLabel('Confirmar senha').fill('Carlos2026x')

    await scope.getByRole('button', { name: /^(Criar conta|Criar perfil)$/ }).click()

    await expect(scope.getByText('Este e-mail já está em uso.')).toBeVisible()
    await expect(scope.getByText('Este nome de usuário já está em uso.')).toBeVisible()
    expect(await readSession(page)).toBeNull()
  })

  test('creates the account and logs in', async ({ page }) => {
    const scope = await openAuth(page, '/register')
    await scope.getByLabel('Nome de usuário').fill('carlos.dev')
    await scope.getByLabel('E-mail').fill('carlos@kurio.test')
    await scope.getByLabel('Senha', { exact: true }).fill('Carlos2026x')
    await scope.getByLabel('Confirmar senha').fill('Carlos2026x')

    await scope.getByRole('button', { name: /^(Criar conta|Criar perfil)$/ }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect.poll(async () => (await readSession(page))?.userId).toMatch(/^usr_/)
    expect((await readSession(page))?.userId).not.toBe(ana.id)
  })
})

test.describe('session lifecycle', () => {
  test('a refresh keeps the session, on / and on /checkout, without a login flash', async ({
    page,
  }) => {
    await loginAs(page, ana, '/checkout')
    await expect(page).toHaveURL(/\/checkout$/)

    const visited: string[] = []
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname)
    })
    await page.reload()

    await expect(page.getByRole('heading', { name: 'Pagamento' })).toBeVisible()
    expect(visited).not.toContain('/login')
    expect((await readSession(page))?.userId).toBe(ana.id)

    await page.goto('/')
    if (isDialogViewport(page)) await expect(page.getByText(ana.displayName)).toBeVisible()
    expect((await readSession(page))?.userId).toBe(ana.id)
  })

  test('logout returns to a guest, clears the session and rotates the guest id', async ({
    page,
  }) => {
    await loginAs(page, ana)
    await expect.poll(async () => (await readSession(page))?.userId).toBe(ana.id)
    const guestBefore = await readGuestId(page)

    await logout(page)

    await expect.poll(() => readSession(page)).toBeNull()
    expect(await readGuestId(page)).not.toBe(guestBefore)
    await page.goto('/checkout')
    await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout$/)
  })

  test('server-side expiry seen on a client navigation resumes after login with the cart intact', async ({
    page,
    mock,
  }) => {
    await loginAs(page, ana, '/checkout')
    await expect(page).toHaveURL(/\/checkout$/)
    const headers = await bearer(page)
    await mock.fetchApi('/cart/items', { method: 'POST', body: EDITION, headers })
    await page.evaluate((draft) => {
      sessionStorage.setItem('kurio:checkout:usr_a', draft)
    }, VALID_DRAFT)

    // Navegação cliente para o início e de volta (histórico) com a sessão já expirada no servidor.
    // No mobile o checkout é tela cheia (sem cabeçalho): sai pelo "Voltar ao carrinho".
    const homeLink = page.getByRole('link', { name: 'KURIO, ir para o início' }).first()
    if (await homeLink.isVisible()) {
      await homeLink.click()
      await expect(page).toHaveURL(/\/$/)
    } else {
      await page.getByRole('link', { name: 'Voltar ao carrinho' }).click()
      await expect(page).toHaveURL(/\/cart$/)
    }
    await mock.expireSessions()
    await page.goBack()

    await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout&reason=expired$/)
    await expect(
      authScope(page).getByText('Sua sessão expirou. Entre novamente para continuar.'),
    ).toBeVisible()
    expect(await readSession(page)).toBeNull()
    await fillLogin(authScope(page), ana.email, ana.password)

    await expect(page).toHaveURL(/\/checkout$/)
    const draft = await page.evaluate(() => sessionStorage.getItem('kurio:checkout:usr_a'))
    expect(draft).toBe(VALID_DRAFT)
    const cart = await mock.fetchApi<{ items: { nftId: string }[] }>('/cart', {
      headers: await bearer(page),
    })
    expect(cart.body.items.some((item) => item.nftId === EDITION.nftId)).toBe(true)
  })

  test('TTL expiry on /checkout redirects to login; another user discards the draft', async ({
    page,
  }) => {
    await page.clock.install()
    await loginAs(page, ana, '/checkout')
    await expect(page).toHaveURL(/\/checkout$/)
    await page.evaluate((draft) => {
      sessionStorage.setItem('kurio:checkout:usr_a', draft)
    }, VALID_DRAFT)

    // `fastForward`, nunca `pauseAt`: pausar o relógio congelaria o atraso do MSW.
    await page.clock.fastForward('01:01:00')

    await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout&reason=expired$/)
    await expect(authScope(page).getByText(/Sua sessão expirou/)).toBeVisible()
    expect(await page.evaluate(() => sessionStorage.getItem('kurio:checkout:usr_a'))).not.toBeNull()

    await fillLogin(authScope(page), bia.email, bia.password)

    await expect(page).toHaveURL(/\/checkout$/)
    expect((await readSession(page))?.userId).toBe(bia.id)
    expect(await page.evaluate(() => sessionStorage.getItem('kurio:checkout:usr_a'))).toBeNull()
  })

  test('the guest cart is merged into the user cart on login', async ({ page, mock }) => {
    const guestId = await readGuestId(page)
    if (guestId === null) throw new Error('sem guestId')
    const guestHeaders = { 'X-Guest-Id': guestId }
    await mock.fetchApi('/cart/items', { method: 'POST', body: EDITION, headers: guestHeaders })

    await loginAs(page, ana)
    await expect.poll(async () => (await readSession(page))?.userId).toBe(ana.id)

    const userCart = await mock.fetchApi<{ items: { editionId: string }[] }>('/cart', {
      headers: await bearer(page),
    })
    expect(userCart.body.items.some((item) => item.editionId === EDITION.editionId)).toBe(true)
    const guestCart = await mock.fetchApi<{ items: unknown[] }>('/cart', { headers: guestHeaders })
    expect(guestCart.body.items).toEqual([])
  })

  // A troca de usuário sem logout (teardown 'switch': cache, socket e rascunho de A) só acontece
  // com a sessão trocada por baixo, o que a UI não oferece; ela é coberta em Vitest
  // (session-manager.test.ts e socket.test.ts). Aqui o caminho real é sair e entrar como B.
  test('user B never sees user A data after switching accounts', async ({ page, mock }) => {
    await loginAs(page, ana)
    await expect.poll(async () => (await readSession(page))?.userId).toBe(ana.id)
    await mock.fetchApi('/cart/items', {
      method: 'POST',
      body: { nftId: 'nft_003', editionId: 'nft_003-1of10', quantity: 1 },
      headers: await bearer(page),
    })
    await logout(page)

    await loginAs(page, bia)
    await expect.poll(async () => (await readSession(page))?.userId).toBe(bia.id)

    if (isDialogViewport(page)) {
      await expect(page.getByText(bia.displayName)).toBeVisible()
      await expect(page.getByText(ana.displayName)).toHaveCount(0)
    }
    const cart = await mock.fetchApi<{ items: { nftId: string }[] }>('/cart', {
      headers: await bearer(page),
    })
    expect(cart.body.items.some((item) => item.nftId === 'nft_003')).toBe(false)
  })
})
