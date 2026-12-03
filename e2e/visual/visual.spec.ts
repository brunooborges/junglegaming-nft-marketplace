import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { ana, guestHeaders, loginAndGo } from '../fixtures/flow'
import { PUBLIC_FIXTURES, waitForMock } from '../fixtures/mock'

/**
 * Comparação visual com os quadros do Figma (`pnpm visual:compare`, ver playwright.visual.config.ts).
 *
 * Para cada tela: abre a rota no build de demonstração (seed determinística, mock reiniciado),
 * captura a página em 2x e a compara com o quadro exportado do Figma (`<tela>.png` em
 * `VISUAL_REFERENCE_DIR`, padrão `design/figma-reference/`; os PNG não são versionados e a tela
 * é ignorada, com aviso, quando o arquivo não existe). Saída por tela em
 * `reports/visual-qa/<tela>/`: `ours.png`, `reference.png`,
 * `diff.png` (2x), `side-by-side.png` (nossa | Figma, em 1x) e `result.json`; o resumo com o
 * percentual de diferença de todas as telas fica em `visual-qa/summary.md`.
 *
 * Regras da comparação:
 * - O quadro do Figma é a régua: nossa captura é recortada (ou completada com magenta, que conta
 *   como diferença) para a altura do quadro. No mobile o quadro é uma tela (414x896): capturamos só
 *   a viewport. No desktop capturamos a página inteira.
 * - Limiar do pixelmatch 0,1 com antialiasing ignorado; o percentual é sobre todos os pixels do quadro.
 */

const ROOT = path.resolve(import.meta.dirname, '../..')
const REFERENCE_DIR = path.resolve(
  ROOT,
  process.env.VISUAL_REFERENCE_DIR ?? 'design/figma-reference',
)
const OUTPUT_DIR = path.join(ROOT, 'reports/visual-qa')
const SCALE = 2
const DESKTOP_WIDTH = 1440
const MOBILE_WIDTH = 414
const MOBILE_HEIGHT = 896
/** O diálogo é centrado na janela; o Figma o põe em y=160 (600 px de altura): 920 px de janela dá o mesmo topo. */
const DESKTOP_DIALOG_VIEWPORT_HEIGHT = 920
/** Quadro do cadastro (656 px de altura) centrado: topo em y=158. */
const REGISTER_DIALOG_VIEWPORT_HEIGHT = 972
const PAD_COLOR = [255, 0, 255, 255] as const
const DIFF_THRESHOLD = 0.1
const NFT_ID = 'nft_001'

interface Screen {
  name: string
  route: string
  device: 'desktop' | 'mobile'
  /** Altura da viewport desktop; padrão = altura do quadro de referência. */
  viewportHeight?: number
  /**
   * Seletores de elementos que o quadro do Figma não tem por causa de dados ou de funções que o
   * quadro omite (ex.: a 4a fileira do catálogo, 12 cartões contra 9; o cabeçalho e a ordenação
   * do mobile). Eles são ocultados na captura ALINHADA; o percentual sem ocultar também é gravado.
   */
  hide?: readonly string[]
  /** Dados da tela (carrinho, login...), depois do reset do mock e antes de abrir a rota. */
  setup?: (page: Page) => Promise<void>
  /** Interação depois de a rota carregar (ex.: marcar "Usar outra carteira?"). */
  afterLoad?: (page: Page) => Promise<void>
}

/** 12 cartões por página (contrato) contra 9 no quadro: some a 4a fileira (cartões 10 a 12). */
const GRID_EXTRA_ROW = ['ul[aria-label="NFTs do catálogo"] > li:nth-child(n+10)'] as const
/** O quadro mobile não tem o cabeçalho do site nem a ordenação do catálogo. */
const MOBILE_HOME_EXTRAS = [
  'a[href="#conteudo"] + div',
  'div:has(> [data-slot="select-trigger"])',
] as const

interface CartSeedLine {
  nftId: string
  editionId: string
  quantity: number
}

/**
 * Carrinho do visitante pela API do mock (o que "Comprar" faz). Edição 1/50 (até 10 por pedido):
 * o quadro desktop tem 3 linhas (2, 6 e 9 un.), o mobile 4 (1, 1, 2 e 2 un.).
 */
const DESKTOP_CART: readonly CartSeedLine[] = [
  { nftId: 'nft_001', editionId: 'nft_001-1of50', quantity: 2 },
  { nftId: 'nft_002', editionId: 'nft_002-1of50', quantity: 6 },
  { nftId: 'nft_006', editionId: 'nft_006-1of50', quantity: 9 },
]
const MOBILE_CART: readonly CartSeedLine[] = [
  { nftId: 'nft_001', editionId: 'nft_001-1of50', quantity: 1 },
  { nftId: 'nft_002', editionId: 'nft_002-1of50', quantity: 1 },
  { nftId: 'nft_006', editionId: 'nft_006-1of50', quantity: 2 },
  { nftId: 'nft_007', editionId: 'nft_007-1of50', quantity: 2 },
]

async function addGuestLines(page: Page, lines: readonly CartSeedLine[]): Promise<void> {
  const headers = await guestHeaders(page)
  for (const line of lines) {
    const status = await page.evaluate(
      async ({ body, extra }) => {
        const response = await fetch('/api/cart/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...extra },
          body: JSON.stringify(body),
        })
        return response.status
      },
      { body: line, extra: headers },
    )
    if (status !== 200) throw new Error(`carrinho: ${line.editionId} respondeu ${String(status)}`)
  }
}

const fillGuestCart = (lines: readonly CartSeedLine[]) => (page: Page) => addGuestLines(page, lines)

/** Entra como Ana levando o carrinho do visitante (o merge do login o traz para a conta). */
const loginWithCart = (lines: readonly CartSeedLine[]) => async (page: Page) => {
  await addGuestLines(page, lines)
  await loginAndGo(page, ana, '/checkout')
}

/** Ana tem carteiras cadastradas; o quadro mostra o formulário vazio: "Usar outra carteira?". */
async function useOtherWallet(page: Page): Promise<void> {
  await page.getByLabel('Usar outra carteira?').check()
}

/** Entra como Ana: o pedido `ord_a_0001` (confirmado) está na seed. */
async function loginAsAna(page: Page): Promise<void> {
  await loginAndGo(page, ana, '/')
}

/** Entra como Ana e abre a tela da conta (perfil e carteiras são privadas). */
const loginAndOpen = (route: string) => (page: Page) => loginAndGo(page, ana, route)

/**
 * Os quadros de conta mostram os formulários vazios. Esvazia os campos de texto e as listas da
 * página (dado da seed, não layout); o resto da tela segue como renderiza.
 */
async function emptyAccountForms(page: Page): Promise<void> {
  const main = page.locator('main')
  for (const field of await main
    .locator('input[type="text"], input[type="email"], input[type="password"]')
    .all()) {
    await field.fill('')
  }
  for (const select of await main.locator('select:not([aria-label="Domínio ENS"])').all()) {
    await select.selectOption('')
  }
  // O último `fill` deixa o campo focado: o quadro não mostra anel de foco.
  await page.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
  })
}

const SCREENS: readonly Screen[] = [
  { name: 'desktop-inicio', route: '/', device: 'desktop', hide: GRID_EXTRA_ROW },
  { name: 'mobile-inicio', route: '/', device: 'mobile', hide: MOBILE_HOME_EXTRAS },
  {
    name: 'desktop-login',
    route: '/login',
    device: 'desktop',
    viewportHeight: DESKTOP_DIALOG_VIEWPORT_HEIGHT,
  },
  { name: 'mobile-login', route: '/login', device: 'mobile' },
  {
    name: 'desktop-cadastro',
    route: '/register',
    device: 'desktop',
    viewportHeight: REGISTER_DIALOG_VIEWPORT_HEIGHT,
  },
  { name: 'mobile-cadastro', route: '/register', device: 'mobile' },
  { name: 'desktop-detalhes-do-nft', route: `/nft/${NFT_ID}`, device: 'desktop' },
  { name: 'mobile-detalhes-do-nft', route: `/nft/${NFT_ID}`, device: 'mobile' },
  {
    name: 'desktop-carrinho-de-nfts',
    route: '/cart',
    device: 'desktop',
    setup: fillGuestCart(DESKTOP_CART),
  },
  {
    name: 'mobile-carrinho-de-nfts',
    route: '/cart',
    device: 'mobile',
    setup: fillGuestCart(MOBILE_CART),
  },
  {
    name: 'desktop-pagamento',
    route: '/checkout',
    device: 'desktop',
    setup: loginWithCart(DESKTOP_CART),
    afterLoad: useOtherWallet,
  },
  {
    name: 'mobile-pagamento',
    route: '/checkout',
    device: 'mobile',
    setup: loginWithCart(MOBILE_CART),
  },
  {
    name: 'desktop-confirmacao-de-pedido',
    route: `/orders/${PUBLIC_FIXTURES.orderIds.aConfirmed}`,
    device: 'desktop',
    setup: loginAsAna,
  },
  {
    name: 'desktop-perfil-do-colecionador',
    route: '/account/profile',
    device: 'desktop',
    setup: loginAndOpen('/account/profile'),
    afterLoad: emptyAccountForms,
  },
  {
    name: 'desktop-carteiras',
    route: '/account/wallets',
    device: 'desktop',
    setup: loginAndOpen('/account/wallets'),
    afterLoad: emptyAccountForms,
  },
]

interface Crop {
  x: number
  y: number
  width: number
  height: number
}

interface Result {
  screen: string
  diffPercent: number
  diffPixels: number
  totalPixels: number
  referenceSize: { width: number; height: number }
  oursPageHeight: number
  /** Só com `alignGrid`: diferença da captura sem o ajuste de fileiras. */
  rawDiffPercent?: number
}

function readPng(file: string): PNG {
  return PNG.sync.read(readFileSync(file))
}

function writePng(file: string, png: PNG): void {
  writeFileSync(file, PNG.sync.write(png))
}

/** Copia `source` para uma tela `width`x`height` (recorta ou completa com `PAD_COLOR`). */
function fitTo(source: PNG, width: number, height: number): PNG {
  const out = new PNG({ width, height })
  for (let i = 0; i < out.data.length; i += 4) out.data.set(PAD_COLOR, i)
  PNG.bitblt(
    source,
    out,
    0,
    0,
    Math.min(width, source.width),
    Math.min(height, source.height),
    0,
    0,
  )
  return out
}

/** Pixels transparentes do quadro (os cantos arredondados dos quadros mobile) não entram na conta. */
function transparencyMask(reference: PNG): Uint8Array {
  const mask = new Uint8Array(reference.width * reference.height)
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    if ((reference.data[pixel * 4 + 3] ?? 255) < 255) mask[pixel] = 1
  }
  return mask
}

function cropPng(source: PNG, region: Crop): PNG {
  const x = Math.max(0, Math.round(region.x * SCALE))
  const y = Math.max(0, Math.round(region.y * SCALE))
  const width = Math.min(source.width - x, Math.round(region.width * SCALE))
  const height = Math.min(source.height - y, Math.round(region.height * SCALE))
  const out = new PNG({ width, height })
  PNG.bitblt(source, out, x, y, width, height, 0, 0)
  return out
}

/** Reduz pela metade (média 2x2) para o lado-a-lado caber em um arquivo manejável. */
function halve(source: PNG): PNG {
  const width = Math.floor(source.width / 2)
  const height = Math.floor(source.height / 2)
  const out = new PNG({ width, height })
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let channel = 0; channel < 4; channel += 1) {
        let sum = 0
        for (let dy = 0; dy < 2; dy += 1) {
          for (let dx = 0; dx < 2; dx += 1) {
            sum += source.data[((y * 2 + dy) * source.width + (x * 2 + dx)) * 4 + channel] ?? 0
          }
        }
        out.data[(y * width + x) * 4 + channel] = Math.round(sum / 4)
      }
    }
  }
  return out
}

function sideBySide(left: PNG, right: PNG): PNG {
  const gap = 16
  const out = new PNG({
    width: left.width + gap + right.width,
    height: Math.max(left.height, right.height),
  })
  for (let i = 0; i < out.data.length; i += 4) out.data.set([60, 60, 60, 255], i)
  PNG.bitblt(left, out, 0, 0, left.width, left.height, 0, 0)
  PNG.bitblt(right, out, 0, 0, right.width, right.height, left.width + gap, 0)
  return out
}

function parseCrop(raw: string | undefined): Crop | null {
  if (!raw) return null
  const [x, y, width, height] = raw.split(',').map(Number)
  if ([x, y, width, height].some((value) => value === undefined || Number.isNaN(value))) {
    throw new Error(`VISUAL_CROP inválido: "${raw}" (use x,y,largura,altura)`)
  }
  return { x: x ?? 0, y: y ?? 0, width: width ?? 0, height: height ?? 0 }
}

/** Rola até o fim e volta: dispara as imagens `loading="lazy"` abaixo da dobra. */
async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = window.innerHeight
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y)
      await new Promise((resolve) => setTimeout(resolve, 60))
    }
    window.scrollTo(0, 0)
  })
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle')
  await scrollThrough(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.skeleton-shimmer').length === 0 &&
      [...document.images].every((image) => image.complete && image.naturalWidth > 0),
    undefined,
    { timeout: 15_000 },
  )
  // Uma passada de layout depois das imagens (alturas dependem delas).
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      }),
  )
}

/** Esconde o painel de cenários de dev (`ScenarioPanel`) nas capturas e nas medições. */
async function hideDevPanel(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    window.localStorage.setItem('kurio-dev-panel', 'hidden')
  })
}

async function resetMock(page: Page): Promise<void> {
  await page.goto('/')
  await waitForMock(page)
  await page.evaluate(async () => {
    const response = await fetch('/api/__mock/reset', { method: 'POST' })
    if (response.status !== 204) throw new Error(`reset: ${String(response.status)}`)
  })
}

function widthSummary(): string[] {
  const file = path.join(OUTPUT_DIR, 'width-1920', 'result.json')
  if (!existsSync(file)) return []
  const results = JSON.parse(readFileSync(file, 'utf8')) as WidthResult[]
  return [
    '## Largura máxima (janela de 1920 px)',
    '',
    '| Tela | Casca | Conteúdo (esq.-dir.) | Rolagem horizontal |',
    '| --- | --- | --- | --- |',
    ...results.map(
      (r) =>
        `| ${r.screen} | ${String(r.shellWidth)} px em x=${String(r.shellLeft)} | ${String(Math.round(r.contentLeft))}-${String(Math.round(r.contentRight))} | ${String(r.pageOverflow)} px |`,
    ),
    '',
  ]
}

function writeSummary(): void {
  const results = readdirSync(OUTPUT_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'width-1920')
    .map((entry) => path.join(OUTPUT_DIR, entry.name, 'result.json'))
    .filter((file) => existsSync(file))
    .map((file) => JSON.parse(readFileSync(file, 'utf8')) as Result)
  const order = SCREENS.map((screen) => screen.name)
  results.sort((a, b) => order.indexOf(a.screen) - order.indexOf(b.screen))
  const lines = [
    '# Visual QA: diferença contra o Figma',
    '',
    '| Tela | Diferença (alinhada) | Sem ocultar extras | Quadro (px CSS) | Página nossa (altura) |',
    '| --- | --- | --- | --- | --- |',
    ...results.map(
      (r) =>
        `| ${r.screen} | ${r.diffPercent.toFixed(2)} % | ${r.rawDiffPercent === undefined ? '-' : `${r.rawDiffPercent.toFixed(2)} %`} | ${String(r.referenceSize.width)}x${String(r.referenceSize.height)} | ${String(r.oursPageHeight)} |`,
    ),
    '',
    ...widthSummary(),
  ]
  writeFileSync(path.join(OUTPUT_DIR, 'summary.md'), lines.join('\n'))
}

/**
 * Largura máxima da página: 1440 px (o quadro do Figma). Em uma janela de 1920 px a casca fica
 * centrada (margem de 240 px de cada lado) e nenhum elemento fora de fluxo fixo passa dela.
 */
const MAX_PAGE_WIDTH = 1440
const WIDE_VIEWPORT = { width: 1920, height: 1080 }
const WIDE_ROUTES = [
  { name: 'inicio', route: '/' },
  { name: 'login', route: '/login' },
  { name: 'cadastro', route: '/register' },
  { name: 'detalhes-do-nft', route: `/nft/${NFT_ID}` },
] as const

interface WidthResult {
  screen: string
  shellWidth: number
  shellLeft: number
  contentLeft: number
  contentRight: number
  pageOverflow: number
}

test('max-width-1920', async ({ browser }) => {
  const dir = path.join(OUTPUT_DIR, 'width-1920')
  mkdirSync(dir, { recursive: true })
  const results: WidthResult[] = []
  for (const entry of WIDE_ROUTES) {
    const context = await browser.newContext({
      viewport: WIDE_VIEWPORT,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    await hideDevPanel(context)
    const page = await context.newPage()
    await resetMock(page)
    await page.goto(entry.route)
    await waitForMock(page)
    await settle(page)
    const measured = await page.evaluate(() => {
      const shell = document.querySelector('a[href="#conteudo"]')?.parentElement
      if (!shell) throw new Error('casca da página não encontrada')
      const shellRect = shell.getBoundingClientRect()
      let left = Infinity
      let right = -Infinity
      for (const element of shell.querySelectorAll('*')) {
        if (element.closest('svg, .sr-only, [role="dialog"]')) continue
        if (getComputedStyle(element).position === 'fixed') continue
        const rect = element.getBoundingClientRect()
        if (rect.width <= 1 || rect.height <= 1) continue
        left = Math.min(left, rect.left)
        right = Math.max(right, rect.right)
      }
      return {
        shellWidth: shellRect.width,
        shellLeft: shellRect.left,
        contentLeft: left,
        contentRight: right,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      }
    })
    await page.screenshot({ path: path.join(dir, `${entry.name}.png`), fullPage: true })
    await context.close()
    results.push({ screen: entry.name, ...measured })
  }
  writeFileSync(path.join(dir, 'result.json'), JSON.stringify(results, null, 2))
  for (const result of results) {
    expect(result.shellWidth, `${result.screen}: casca`).toBeLessThanOrEqual(MAX_PAGE_WIDTH)
    expect(result.contentLeft, `${result.screen}: conteúdo à esquerda`).toBeGreaterThanOrEqual(
      (WIDE_VIEWPORT.width - MAX_PAGE_WIDTH) / 2,
    )
    expect(result.contentRight, `${result.screen}: conteúdo à direita`).toBeLessThanOrEqual(
      (WIDE_VIEWPORT.width + MAX_PAGE_WIDTH) / 2,
    )
    expect(result.pageOverflow, `${result.screen}: rolagem horizontal`).toBeLessThanOrEqual(0)
  }
})

test.afterAll(() => {
  mkdirSync(OUTPUT_DIR, { recursive: true })
  writeSummary()
})

for (const screen of SCREENS) {
  test(screen.name, async ({ browser }) => {
    const referenceFile = path.join(REFERENCE_DIR, `${screen.name}.png`)
    if (!existsSync(referenceFile)) {
      const message = `${screen.name}: referência ausente (${referenceFile}); defina VISUAL_REFERENCE_DIR ou coloque o PNG exportado do Figma nesse caminho`
      console.warn(message)
      test.skip(true, message)
    }
    const reference = readPng(referenceFile)
    const refWidthCss = reference.width / SCALE
    const refHeightCss = reference.height / SCALE
    const isMobile = screen.device === 'mobile'
    const viewport = isMobile
      ? { width: MOBILE_WIDTH, height: MOBILE_HEIGHT }
      : { width: DESKTOP_WIDTH, height: screen.viewportHeight ?? refHeightCss }

    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: SCALE,
      reducedMotion: 'reduce',
    })
    await hideDevPanel(context)
    const page = await context.newPage()
    await resetMock(page)
    await screen.setup?.(page)
    await page.goto(screen.route)
    await waitForMock(page)
    await settle(page)
    if (screen.afterLoad) {
      await screen.afterLoad(page)
      await settle(page)
    }
    const oursPageHeight = await page.evaluate(() => document.documentElement.scrollHeight)

    const dir = path.join(OUTPUT_DIR, screen.name)
    mkdirSync(dir, { recursive: true })
    const capture = () =>
      page.screenshot({ fullPage: !isMobile, animations: 'disabled', caret: 'hide' })
    const rawShot = await capture()
    let shot = rawShot
    if (screen.hide) {
      await page.addStyleTag({ content: `${screen.hide.join(', ')} { display: none !important; }` })
      shot = await capture()
    }
    await context.close()

    const oursRaw = PNG.sync.read(rawShot)
    const ignoreMask = transparencyMask(reference)
    const ignored = ignoreMask.reduce((sum, value) => sum + value, 0)
    const ours = fitTo(PNG.sync.read(shot), reference.width, reference.height)
    const rawFit = fitTo(oursRaw, reference.width, reference.height)
    const rawDiffPixels =
      screen.hide === undefined
        ? null
        : pixelmatch(rawFit.data, reference.data, null, reference.width, reference.height, {
            threshold: DIFF_THRESHOLD,
            includeAA: false,
            ignoreMask,
          })
    const diff = new PNG({ width: reference.width, height: reference.height })
    const diffPixels = pixelmatch(
      ours.data,
      reference.data,
      diff.data,
      reference.width,
      reference.height,
      { threshold: DIFF_THRESHOLD, includeAA: false, ignoreMask },
    )
    const totalPixels = reference.width * reference.height - ignored

    writePng(path.join(dir, 'ours.png'), ours)
    writePng(path.join(dir, 'ours-full.png'), oursRaw)
    writePng(path.join(dir, 'reference.png'), reference)
    writePng(path.join(dir, 'diff.png'), diff)
    writePng(path.join(dir, 'side-by-side.png'), sideBySide(halve(ours), halve(reference)))

    const crop = parseCrop(process.env.VISUAL_CROP)
    if (crop) {
      const [o, r, d] = [ours, reference, diff].map((image) => cropPng(image, crop)) as [
        PNG,
        PNG,
        PNG,
      ]
      writePng(path.join(dir, 'crop-ours.png'), o)
      writePng(path.join(dir, 'crop-reference.png'), r)
      writePng(path.join(dir, 'crop-diff.png'), d)
      writePng(path.join(dir, 'crop-side-by-side.png'), sideBySide(o, r))
    }

    const result: Result = {
      screen: screen.name,
      diffPercent: (diffPixels / totalPixels) * 100,
      diffPixels,
      totalPixels,
      referenceSize: { width: refWidthCss, height: refHeightCss },
      oursPageHeight,
      ...(rawDiffPixels === null ? {} : { rawDiffPercent: (rawDiffPixels / totalPixels) * 100 }),
    }
    writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 2))
    console.warn(
      `${screen.name}: ${result.diffPercent.toFixed(2)} % (page height ${String(oursPageHeight)})`,
    )
  })
}
