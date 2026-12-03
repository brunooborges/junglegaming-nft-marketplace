import type { Locator, Page, Request } from '@playwright/test'
import type { NftListPage } from '../src/contracts'
import { expect, test, waitForMock, type MockControl } from './fixtures/mock'

const DESKTOP_MIN_WIDTH = 1024
const PAGE_SIZE = 12

const isDesktop = (page: Page): boolean => (page.viewportSize()?.width ?? 0) >= DESKTOP_MIN_WIDTH

async function open(page: Page, path = '/'): Promise<void> {
  await page.goto(path)
  await waitForMock(page)
}

const grid = (page: Page): Locator => page.getByRole('list', { name: 'NFTs do catálogo' })
const refreshing = (page: Page): Locator =>
  page.getByRole('status', { name: 'Atualizando resultados' })

const shownNames = (page: Page): Promise<string[]> =>
  grid(page).getByRole('heading').allTextContents()

async function apiNames(mock: MockControl, query: string): Promise<string[]> {
  const response = await mock.fetchApi<NftListPage>(`/nfts${query === '' ? '' : `?${query}`}`)
  expect(response.status).toBe(200)
  return response.body.items.map((item) => item.name)
}

async function expectShown(page: Page, names: string[]): Promise<void> {
  await expect.poll(() => shownNames(page)).toEqual(names)
  await expect(refreshing(page)).toBeHidden()
}

function urlParams(page: Page): Record<string, unknown> {
  const params: Record<string, unknown> = {}
  for (const [key, value] of new URL(page.url()).searchParams) {
    try {
      params[key] = JSON.parse(value)
    } catch {
      params[key] = value
    }
  }
  return params
}

interface Filters {
  scope: Locator
  close: () => Promise<void>
}

async function openFilters(page: Page): Promise<Filters> {
  if (isDesktop(page)) {
    return {
      scope: page.getByRole('complementary', { name: 'Filtros' }),
      close: () => Promise.resolve(),
    }
  }
  await page.getByRole('button', { name: 'Filtros' }).click()
  const dialog = page.getByRole('dialog', { name: 'Filtros' })
  await expect(dialog).toBeVisible()
  return {
    scope: dialog,
    close: async () => {
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
    },
  }
}

async function toggle(page: Page, option: RegExp | string): Promise<void> {
  const { scope, close } = await openFilters(page)

  await scope.getByRole('checkbox', { name: option }).click({ force: true })
  await close()
}

async function chooseSort(page: Page, label: string): Promise<void> {
  await page.getByRole('combobox', { name: /Ordenar por/ }).click()
  await page.getByRole('option', { name: label }).click()
}

test.describe('catalog: filters, sort, pagination and history', () => {
  test('combines search, collection, chain, price and sort, and resets the page on each change', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    await expectShown(page, await apiNames(mock, ''))

    await page.getByRole('link', { name: 'Página 2' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expectShown(page, await apiNames(mock, 'page=2'))

    await toggle(page, /Arte Digital/)
    await toggle(page, /Fotografia/)
    await expect(page).not.toHaveURL(/page=/)
    await expectShown(page, await apiNames(mock, 'collections=arte-digital&collections=fotografia'))

    await toggle(page, /Ethereum/)
    await expectShown(
      page,
      await apiNames(mock, 'collections=arte-digital&collections=fotografia&chains=ethereum'),
    )

    await chooseSort(page, 'Menor preço')
    await expectShown(
      page,
      await apiNames(
        mock,
        'collections=arte-digital&collections=fotografia&chains=ethereum&sort=price_asc',
      ),
    )

    const { scope, close } = await openFilters(page)
    const minThumb = scope.getByRole('slider', { name: 'Preço mínimo' })
    await minThumb.focus()
    for (let presses = 0; presses < 10; presses += 1) await minThumb.press('PageUp')
    await expect(scope.getByText('Preço: 1.02 - 12.30 ETH')).toBeVisible()
    await scope.getByRole('button', { name: 'Aplicar' }).click()
    await close()
    await expect.poll(() => urlParams(page).priceMin).toBe('1.02')
    await expectShown(
      page,
      await apiNames(
        mock,
        'collections=arte-digital&collections=fotografia&chains=ethereum&sort=price_asc&priceMin=1.02',
      ),
    )

    const withQuery = new URL(page.url())
    withQuery.searchParams.set('q', 'a')
    await open(page, `${withQuery.pathname}${withQuery.search}`)
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expectShown(
      page,
      await apiNames(
        mock,
        'q=a&collections=arte-digital&collections=fotografia&chains=ethereum&sort=price_asc&priceMin=1.02',
      ),
    )
  })

  test('paginates the whole catalog and goes back to page 1 when the sort changes', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    await expectShown(page, await apiNames(mock, ''))
    await expect(page.getByRole('navigation', { name: 'Paginação' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Página 1' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await page.getByRole('link', { name: 'Próxima página' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expectShown(page, await apiNames(mock, 'page=2'))
    await expect(page.getByRole('link', { name: 'Página 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await page.getByRole('link', { name: 'Página 6' }).click()
    const last = await apiNames(mock, 'page=6')
    expect(last.length).toBeLessThan(PAGE_SIZE)
    await expectShown(page, last)
    await expect(page.getByRole('link', { name: 'Próxima página' })).toHaveCount(0)

    await chooseSort(page, 'Maior preço')
    await expect(page).not.toHaveURL(/page=/)
    await expectShown(page, await apiNames(mock, 'sort=price_desc'))
  })

  test('tabs are links: Novos lançamentos and Em alta change the results', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    const tabs = page.getByRole('navigation', { name: 'Seções do catálogo' })
    await expect(tabs.getByRole('link', { name: 'Todos os NFTs' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await tabs.getByRole('link', { name: 'Novos lançamentos' }).click()
    await expect(tabs.getByRole('link', { name: 'Novos lançamentos' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expectShown(page, await apiNames(mock, 'tab=new'))

    await tabs.getByRole('link', { name: 'Em alta' }).click()
    await expectShown(page, await apiNames(mock, 'tab=trending'))
  })

  test('back, forward and reload restore the exact URL and results', async ({ page, mock }) => {
    await open(page, '/')
    await expectShown(page, await apiNames(mock, ''))
    const initialUrl = page.url()

    await toggle(page, /Música/)
    await expectShown(page, await apiNames(mock, 'collections=musica'))
    const filteredUrl = page.url()
    await chooseSort(page, 'Menor preço')
    await expectShown(page, await apiNames(mock, 'collections=musica&sort=price_asc'))
    const sortedUrl = page.url()

    await page.goBack()
    await expect(page).toHaveURL(filteredUrl)
    await expectShown(page, await apiNames(mock, 'collections=musica'))
    await page.goBack()
    await expect(page).toHaveURL(initialUrl)
    await expectShown(page, await apiNames(mock, ''))

    await page.goForward()
    await page.goForward()
    await expect(page).toHaveURL(sortedUrl)
    await expectShown(page, await apiNames(mock, 'collections=musica&sort=price_asc'))

    await page.reload()
    await waitForMock(page)
    await expect(page).toHaveURL(sortedUrl)
    await expectShown(page, await apiNames(mock, 'collections=musica&sort=price_asc'))
    const { scope, close } = await openFilters(page)
    await expect(scope.getByRole('checkbox', { name: /Música/ })).toBeChecked()
    await close()
    await expect(page.getByRole('combobox', { name: /Ordenar por/ })).toContainText('Menor preço')
  })

  test('applies the q param from the URL, keeps it through the filters and restores it on Back', async ({
    page,
    mock,
  }) => {
    await open(page, '/?q=ritmo')
    await expectShown(page, await apiNames(mock, 'q=ritmo'))
    await expect(page.getByRole('searchbox')).toHaveCount(0)

    await toggle(page, /Arte Digital/)
    await expectShown(page, await apiNames(mock, 'q=ritmo&collections=arte-digital'))
    expect(urlParams(page).q).toBe('ritmo')

    await page.goBack()
    await expect.poll(() => urlParams(page).collections).toBeUndefined()
    expect(urlParams(page).q).toBe('ritmo')
    await expectShown(page, await apiNames(mock, 'q=ritmo'))
  })

  test('garbage in the URL falls back to the default catalog', async ({ page, mock }) => {
    await open(page, '/?tab=bogus&page=-3&collections=nope&sort=x&q=%20%20')

    await expectShown(page, await apiNames(mock, ''))
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expect(page.getByRole('combobox', { name: /Ordenar por/ })).toContainText(
      'Listados recentemente',
    )
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflows).toBe(false)
  })

  test('a page beyond the last one is replaced by the last page', async ({ page, mock }) => {
    await open(page, '/?page=99')

    await expect(page).toHaveURL(/page=6/)
    await expectShown(page, await apiNames(mock, 'page=6'))
  })
})

test.describe('catalog: single-string list filters', () => {
  test('the footer collection links filter the catalog (single string in the URL)', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    await expectShown(page, await apiNames(mock, ''))

    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Fotografia', exact: true })
      .click()

    await expectShown(page, await apiNames(mock, 'collections=fotografia'))
    const { scope, close } = await openFilters(page)
    await expect(scope.getByRole('checkbox', { name: /Fotografia/ })).toBeChecked()
    await close()
  })

  test('has the #catalogo anchor around the grid and no search field', async ({ page }) => {
    await open(page, '/')

    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expect(page.locator('#busca')).toHaveCount(0)
    await expect(
      page.locator('#catalogo').getByRole('list', { name: 'NFTs do catálogo' }),
    ).toBeVisible()
  })

  test('the #catalogo hash brings the catalog into view', async ({ page }) => {
    await open(page, '/#catalogo')

    await expect(page.locator('#catalogo')).toBeInViewport()
  })

  test('every catalog image loads, with the four artworks in use', async ({ page, mock }) => {
    await open(page, '/')
    await expectShown(page, await apiNames(mock, ''))

    const images = grid(page).getByRole('img')
    expect(await images.count()).toBe(PAGE_SIZE)
    for (const image of await images.all()) {
      await image.scrollIntoViewIfNeeded()
      await expect
        .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0)
    }
    const sources = new Set(
      await images.evaluateAll((elements) =>
        elements.map((element) => new URL((element as HTMLImageElement).src).pathname),
      ),
    )
    expect(sources.size).toBe(4)
  })
})

test.describe('catalog: layout by breakpoint', () => {
  test('the filters are a sidebar on desktop and a Sheet below it', async ({ page }) => {
    await open(page, '/')
    const sidebar = page.getByRole('complementary', { name: 'Filtros' })
    const trigger = page.getByRole('button', { name: 'Filtros' })

    if (isDesktop(page)) {
      await expect(sidebar).toBeVisible()
      await expect(trigger).toBeHidden()
      await expect(sidebar.getByRole('link', { name: /NFT em destaque/ })).toBeVisible()
    } else {
      await expect(sidebar).toBeHidden()
      await expect(trigger).toBeVisible()
      await trigger.click()
      const dialog = page.getByRole('dialog', { name: 'Filtros' })
      await expect(dialog.getByRole('checkbox', { name: /Música/ })).toBeVisible()
      await expect(dialog.getByRole('slider')).toHaveCount(2)
      await dialog.getByRole('checkbox', { name: /Música/ }).click({ force: true })
      await dialog.getByRole('button', { name: 'Fechar' }).click()
      await expect(dialog).toBeHidden()
      await expect(trigger).toHaveAccessibleName('Filtros, 1 ativo')
    }
  })

  test('has no horizontal overflow', async ({ page, mock }) => {
    await open(page, '/')
    await expectShown(page, await apiNames(mock, ''))

    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflows).toBe(false)
  })
})

test.describe('catalog: empty state', () => {
  test.use({ scenarios: ['catalog-empty'] })

  test('shows the empty state without the featured banner or pagination', async ({ page }) => {
    await open(page, '/')

    await expect(page.getByRole('heading', { name: 'Nenhum NFT encontrado' })).toBeVisible()
    await expect(page.getByRole('link', { name: /NFT em destaque/ })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Paginação' })).toHaveCount(0)
    await expect(page.getByText('0 NFTs encontrados')).toBeAttached()
  })
})

test.describe('catalog: empty search result', () => {
  test('offers "Limpar filtros" and restores the full catalog', async ({ page, mock }) => {
    await open(page, '/?q=zzzz-nao-existe')

    await expect(page.getByRole('heading', { name: 'Nenhum NFT encontrado' })).toBeVisible()
    await page.getByRole('button', { name: 'Limpar filtros' }).click()

    await expectShown(page, await apiNames(mock, ''))
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expect.poll(() => urlParams(page).q).toBeUndefined()
  })
})

test.describe('catalog: transient failure', () => {
  test.use({ scenarios: ['flaky-then-ok'] })

  test('shows the error after the automatic retries and recovers with "Tentar novamente"', async ({
    page,
    mock,
  }) => {
    await open(page, '/')

    const alert = page.locator('#catalogo').getByRole('alert')
    await expect(alert).toContainText('Não foi possível carregar os NFTs', { timeout: 15_000 })
    await alert.getByRole('button', { name: 'Tentar novamente' }).click()

    await expect(grid(page).getByRole('listitem')).toHaveCount(PAGE_SIZE)
    await expect(page.locator('#catalogo').getByRole('alert')).toHaveCount(0)
    await expectShown(page, await apiNames(mock, ''))
  })
})

test.describe('catalog: slow responses', () => {
  test.use({ scenarios: ['slow'] })

  test('shows skeletons first, then keeps the grid with a refresh indicator on the next query', async ({
    page,
    mock,
  }) => {
    await open(page, '/')
    await expect(page.getByRole('status', { name: 'Carregando NFTs' })).toBeVisible()
    await expect(grid(page).getByRole('listitem')).toHaveCount(PAGE_SIZE, { timeout: 10_000 })
    const before = await shownNames(page)

    await page.getByRole('link', { name: 'Em alta' }).click()

    await expect(refreshing(page)).toBeVisible()
    await expect(grid(page)).toHaveAttribute('aria-busy', 'true')
    expect(await shownNames(page)).toEqual(before)
    await expect(refreshing(page)).toBeHidden({ timeout: 10_000 })
    await expect(grid(page)).toHaveAttribute('aria-busy', 'false')
    await mock.setScenarios([])
    await expectShown(page, await apiNames(mock, 'tab=trending'))
  })
})

test.describe('catalog: out-of-order responses', () => {
  test.use({ scenarios: ['out-of-order'] })

  test('never shows the page of an older request that arrives last', async ({ page, mock }) => {
    const isNftsPage = (request: Request, pageNumber: string): boolean => {
      const url = new URL(request.url())
      return url.pathname === '/api/nfts' && url.searchParams.get('page') === pageNumber
    }
    const settled = (pageNumber: string): Promise<void> =>
      new Promise((resolve) => {
        const onSettled = (request: Request): void => {
          if (!isNftsPage(request, pageNumber)) return
          page.off('requestfinished', onSettled)
          page.off('requestfailed', onSettled)
          resolve()
        }
        page.on('requestfinished', onSettled)
        page.on('requestfailed', onSettled)
      })

    await open(page, '/')
    await expect(grid(page).getByRole('listitem')).toHaveCount(PAGE_SIZE, { timeout: 10_000 })

    await page.getByRole('link', { name: 'Página 2' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(refreshing(page)).toBeHidden()

    const thirdSettled = settled('3')
    const fourthResponse = page.waitForResponse((response) => isNftsPage(response.request(), '4'))
    await page.getByRole('link', { name: 'Página 3' }).click()
    await expect(page).toHaveURL(/page=3/)
    await page.getByRole('link', { name: 'Página 4' }).click()
    await expect(page).toHaveURL(/page=4/)

    await (await fourthResponse).finished()
    await thirdSettled
    await expect(refreshing(page)).toBeHidden({ timeout: 10_000 })

    const finalNames = await shownNames(page)
    await mock.setScenarios([])
    expect(finalNames).toEqual(await apiNames(mock, 'page=4'))
    await expect(page.getByRole('link', { name: 'Página 4' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
