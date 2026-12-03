import { defineConfig, devices } from '@playwright/test'

const PORT = 4174

const MOCK_ONLY_SPECS = /(^|[\\/])(mocks|socket|realtime)\.spec\.ts$/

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
      name: 'tablet',
      testIgnore: [VISUAL_SPECS, MOCK_ONLY_SPECS],
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'mobile-chromium',
      testIgnore: [VISUAL_SPECS, MOCK_ONLY_SPECS],
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: `pnpm build:demo && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
