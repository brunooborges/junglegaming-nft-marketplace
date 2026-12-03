import { defineConfig, devices } from '@playwright/test'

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

        reuseExistingServer: false,
        timeout: 180_000,
      },
})
