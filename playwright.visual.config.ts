import { defineConfig, devices } from '@playwright/test'

/**
 * Comparação visual contra os quadros do Figma (`pnpm visual:compare`). Fica fora da suíte normal
 * (`playwright.config.ts` ignora `e2e/visual`): não é um teste de regressão, é uma ferramenta que
 * grava imagens e o percentual de diferença em `reports/visual-qa/`. Os quadros exportados do Figma
 * não são versionados: ficam em `design/figma-reference/` (ou em `VISUAL_REFERENCE_DIR`) e uma tela
 * sem o PNG correspondente é ignorada.
 *
 * Variáveis opcionais:
 * - `VISUAL_BASE_URL`: usa um servidor já no ar (ex.: `pnpm dev:mocks`) em vez do build de demo.
 * - `VISUAL_REFERENCE_DIR`: pasta com os PNG dos quadros (`<tela>.png`); padrão `design/figma-reference`.
 * - `VISUAL_CROP="x,y,largura,altura"`: recorte em px CSS, grava `crop-*.png` por tela.
 * Filtre telas com `--grep desktop-inicio`.
 */
const PORT = 4174
const externalUrl = process.env.VISUAL_BASE_URL

export default defineConfig({
  testDir: './e2e/visual',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  timeout: 120_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: externalUrl ?? `http://localhost:${PORT}`,
    reducedMotion: 'reduce',
    deviceScaleFactor: 2,
  },
  webServer: externalUrl
    ? undefined
    : {
        command: `pnpm build:demo && pnpm exec vite preview --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        // Reaproveitar um preview antigo mostraria um build velho: sempre reconstrói.
        reuseExistingServer: false,
        timeout: 180_000,
      },
})
