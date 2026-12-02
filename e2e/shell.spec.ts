import { expect, test, type Locator, type Page } from '@playwright/test'

const MOBILE_MAX_WIDTH = 767

function isMobile(page: Page): boolean {
  const viewport = page.viewportSize()
  return viewport !== null && viewport.width <= MOBILE_MAX_WIDTH
}

/** Só `outline` conta: um box-shadow qualquer (sombra decorativa) não é indicador de foco. */
async function hasFocusIndicator(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const el = document.activeElement
    if (!el) return false
    const style = getComputedStyle(el)
    return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
  })
}

interface FocusSnapshot {
  inTabBar: boolean
  inFooter: boolean
  label: string
  /** Distância entre a base do elemento focado e o topo da tab bar (>= 0: não encoberto). */
  clearanceAboveTabBar: number
}

const TAB_BAR_LABEL = 'Navegação rápida'
const MAX_TAB_PRESSES = 120

async function readFocus(page: Page): Promise<FocusSnapshot> {
  return page.evaluate((barLabel) => {
    const el = document.activeElement
    const bar = document.querySelector(`nav[aria-label="${barLabel}"]`)
    if (!el || !bar) throw new Error('Foco ou tab bar ausente')
    const rect = el.getBoundingClientRect()
    return {
      inTabBar: bar.contains(el),
      inFooter: Boolean(el.closest('footer')),
      label: el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 40),
      clearanceAboveTabBar: bar.getBoundingClientRect().top - rect.bottom,
    }
  }, TAB_BAR_LABEL)
}
async function getBox(locator: Locator): Promise<{ y: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Elemento sem caixa de layout (oculto ou fora do DOM)')
  return box
}

async function getAnimationName(page: Page, id: string): Promise<string> {
  return page.evaluate((probeId) => {
    const el = document.getElementById(probeId)
    if (!el) throw new Error(`Elemento #${probeId} não encontrado`)
    return getComputedStyle(el).animationName
  }, id)
}

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

test.describe('shell layout', () => {
  test('shows header and footer on desktop and the tab bar on mobile', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('contentinfo')).toBeAttached()
    await expect(page.getByRole('link', { name: 'Kurio, ir para o início' })).toBeVisible()

    if (isMobile(page)) {
      await expect(page.getByRole('navigation', { name: 'Navegação rápida' })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Seções do site' })).toBeHidden()
      await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible()
    } else {
      await expect(page.getByRole('navigation', { name: 'Navegação rápida' })).toBeHidden()
      const nav = page.getByRole('navigation', { name: 'Seções do site' })
      await expect(nav).toBeVisible()
      await expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute(
        'aria-current',
        'page',
      )
      await expect(page.getByRole('link', { name: 'Buscar' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeHidden()
    }
  })

  test('footer renders the three bands and the copyright', async ({ page }) => {
    await page.goto('/')

    const footer = page.getByRole('contentinfo')
    await footer.scrollIntoViewIfNeeded()
    await expect(footer.getByText('Antecipe-se ao próximo lançamento')).toBeVisible()
    await expect(footer.getByRole('link', { name: 'contato@email.com' })).toBeVisible()
    await expect(footer.getByRole('heading', { name: 'Coleções' })).toBeVisible()
    await expect(footer.getByText('© 2026 Kurio. Propriedade digital para todos.')).toBeVisible()
  })

  test('the tab bar never hides the footer copyright', async ({ page }) => {
    test.skip(!isMobile(page), 'Tab bar only exists on mobile')
    await page.goto('/')

    const copyright = page.getByText('© 2026 Kurio. Propriedade digital para todos.')
    await expect(copyright).toBeAttached()
    // A troca da web font muda a altura da página depois do primeiro layout: espera as fontes e
    // rola até o fim de novo até a posição estabilizar, em vez de medir um scroll antigo.
    await page.evaluate(() => document.fonts.ready)
    const bar = page.getByRole('navigation', { name: 'Navegação rápida' })
    await expect
      .poll(async () => {
        await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight)
        })
        const copyrightBox = await getBox(copyright)
        const barBox = await getBox(bar)
        return copyrightBox.y + copyrightBox.height - barBox.y
      })
      .toBeLessThanOrEqual(1)
  })

  test('newsletter does not fake success', async ({ page }) => {
    await page.goto('/')

    const footer = page.getByRole('contentinfo')
    await footer.getByLabel('E-mail').fill('invalido')
    await footer.getByRole('button', { name: 'Enviar' }).click()
    await expect(footer.getByRole('alert')).toHaveText('Informe um e-mail válido.')

    await footer.getByLabel('E-mail').fill('ana@kurio.test')
    await footer.getByRole('button', { name: 'Enviar' }).click()
    await expect(footer.getByRole('status')).toContainText('Newsletter indisponível')
  })

  test('the search anchor keeps the user on the home route', async ({ page }) => {
    await page.goto('/')

    await page.getByRole('link', { name: 'Buscar' }).click()
    await expect(page).toHaveURL(/\/#busca$/)
  })
})

test.describe('keyboard and focus', () => {
  test('tab order reaches the skip link, then navigation, then actions, all with a visible ring', async ({
    page,
  }) => {
    test.skip(isMobile(page), 'Desktop header order; mobile covered below')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const expectedOrder = [
      'Pular para o conteúdo',
      'Kurio, ir para o início',
      'Início',
      'Mercado',
      'Buscar',
      'Carrinho',
      'Entrar',
    ]
    for (const name of expectedOrder) {
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name, exact: true }).first()).toBeFocused()
      expect(await hasFocusIndicator(page), `focus indicator on "${name}"`).toBe(true)
    }
  })

  test('mobile header controls and the tab bar links show a visible ring', async ({ page }) => {
    test.skip(!isMobile(page), 'Mobile only')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused()
    expect(await hasFocusIndicator(page)).toBe(true)

    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Kurio, ir para o início' })).toBeFocused()
    expect(await hasFocusIndicator(page)).toBe(true)

    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeFocused()
    expect(await hasFocusIndicator(page)).toBe(true)

    const bar = page.getByRole('navigation', { name: 'Navegação rápida' })
    for (const name of ['Início', 'Buscar', 'Carrinho', 'Minha conta']) {
      await bar.getByRole('link', { name }).focus()
      await expect(bar.getByRole('link', { name })).toBeFocused()
      expect(await hasFocusIndicator(page), `focus indicator on tab "${name}"`).toBe(true)
    }
  })

  test('keyboard focus in the footer is never hidden behind the fixed tab bar', async ({
    page,
  }) => {
    test.skip(!isMobile(page), 'Tab bar only exists on mobile')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    let footerStops = 0
    let reachedTabBar = false
    for (let press = 0; press < MAX_TAB_PRESSES && !reachedTabBar; press++) {
      await page.keyboard.press('Tab')
      const focus = await readFocus(page)
      if (focus.inTabBar) {
        reachedTabBar = true
      } else if (focus.inFooter) {
        footerStops++
        // O navegador rola o elemento focado para a vista; aguarda a posição estabilizar.
        await expect
          .poll(async () => (await readFocus(page)).clearanceAboveTabBar, {
            message: `foco em "${focus.label}" encoberto pela tab bar`,
          })
          .toBeGreaterThanOrEqual(0)
      }
    }

    expect(footerStops).toBeGreaterThanOrEqual(8)
    expect(reachedTabBar).toBe(true)
  })

  test('reserves scroll padding for the tab bar only where it exists', async ({ page }) => {
    await page.goto('/')

    const padding = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom),
    )
    if (isMobile(page)) {
      const bar = page.getByRole('navigation', { name: TAB_BAR_LABEL })
      const box = await getBox(bar)
      expect(padding).toBeGreaterThanOrEqual(box.height - 1)
    } else {
      expect(padding).toBe(0)
    }
  })

  test('footer links and the newsletter controls show a visible ring', async ({ page }) => {
    await page.goto('/')

    const footer = page.getByRole('contentinfo')
    for (const locator of [
      footer.getByLabel('E-mail'),
      footer.getByRole('button', { name: 'Enviar' }),
      footer.getByRole('link', { name: 'Arte digital' }),
    ]) {
      await locator.focus()
      await expect(locator).toBeFocused()
      expect(await hasFocusIndicator(page)).toBe(true)
    }
  })

  test('the mobile menu sheet traps focus and closes on Escape', async ({ page }) => {
    test.skip(!isMobile(page), 'Mobile only')
    await page.goto('/')

    const trigger = page.getByRole('button', { name: 'Abrir menu' })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Menu' })
    await expect(dialog).toBeVisible()

    const focusableCount = await dialog.locator('a[href], button:not([disabled])').count()
    for (let i = 0; i < focusableCount + 2; i++) {
      await page.keyboard.press('Tab')
      const insideDialog = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="dialog"]')),
      )
      expect(insideDialog, `focus stayed inside the sheet at Tab #${String(i + 1)}`).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })
})

test.describe('out-of-scope items', () => {
  test('every visible "em breve" item has a visual cue (reduced opacity), not only a tooltip', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const items = await page.locator('[data-coming-soon]').all()
    const visible: Locator[] = []
    for (const item of items) {
      if (await item.isVisible()) visible.push(item)
    }
    // Rodapé (Minha coleção etc. + redes sociais) existe em todos os viewports.
    expect(visible.length).toBeGreaterThan(8)

    for (const item of visible) {
      const opacity = await item.evaluate((el) => parseFloat(getComputedStyle(el).opacity))
      expect(opacity, `opacidade de "${await item.textContent()}"`).toBeLessThan(1)
      expect(opacity).toBeGreaterThanOrEqual(0.7)
    }
  })
})

test.describe('motion', () => {
  test('skeleton shimmer animates by default and stops with prefers-reduced-motion', async ({
    page,
  }) => {
    // Rota inexistente não usa skeleton; renderiza um bloco de teste com a mesma classe.
    await page.goto('/')
    await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.id = 'skeleton-probe'
      probe.className = 'skeleton-shimmer'
      probe.style.cssText = 'width:100px;height:20px'
      document.body.append(probe)
    })

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    expect(await getAnimationName(page, 'skeleton-probe')).toBe('shimmer')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await getAnimationName(page, 'skeleton-probe')).toBe('none')
  })
})

test.describe('responsive overflow', () => {
  for (const width of [390, 768, 1440]) {
    test(`has no horizontal overflow at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await page.getByRole('contentinfo').scrollIntoViewIfNeeded()

      expect(await hasHorizontalOverflow(page)).toBe(false)
    })
  }
})

test.describe('navigation announcements', () => {
  test('moves focus to the main content and announces the title after navigating', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('main')).not.toBeFocused()

    // A rota 404 é a única outra rota deste passo; navegação cliente via history do roteador.
    await page.evaluate(() => {
      history.pushState({}, '', '/rota-que-nao-existe')
      dispatchEvent(new PopStateEvent('popstate'))
    })

    await expect(
      page.getByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeVisible()
    await expect(page.getByTestId('route-announcer')).toHaveText('Página não encontrada · Kurio')
    await expect(page.getByRole('main')).toBeFocused()
  })
})
