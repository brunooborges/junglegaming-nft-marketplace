import { defineConfig, devices } from '@playwright/test'

// Porta própria do build de demonstração (com MSW): um `vite preview` antigo na 4173 (build sem
// mocks) nunca é reaproveitado por engano.
const PORT = 4174

// Specs do servidor mock (HTTP e Socket.IO) não dependem de viewport: só o projeto desktop os roda.
const MOCK_ONLY_SPECS = /(^|[\\/])(mocks|socket|realtime)\.spec\.ts$/

// Comparação com o Figma (`pnpm visual:compare`, playwright.visual.config.ts): fora da suíte normal.
const VISUAL_SPECS = /[\\/]visual[\\/]/

export default defineConfig({
  testDir: './e2e',
  testIgnore: VISUAL_SPECS,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      // Sem frame tablet no Figma: 768 px deriva do desktop (ARCHITECTURE.md §16, FG2).
      name: 'tablet',
      testIgnore: [VISUAL_SPECS, MOCK_ONLY_SPECS],
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
    },
    {
      // Perfil mobile do Chrome em 390x844 (largura de referência do Figma).
      name: 'mobile-chromium',
      testIgnore: [VISUAL_SPECS, MOCK_ONLY_SPECS],
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    // Build de demonstração (com MSW): o e2e fala com o servidor mock; `pnpm build` não o inclui.
    command: `pnpm build:demo && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
