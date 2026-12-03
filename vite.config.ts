import { rmSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

function dropMockServiceWorker(keep: boolean): Plugin {
  let outDir = ''
  return {
    name: 'kurio:drop-mock-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      if (!keep) rmSync(path.join(outDir, 'mockServiceWorker.js'), { force: true })
    },
  }
}

function preloadCriticalFonts(): Plugin {
  const CRITICAL = /roboto-mono-latin-(400|500|700)-normal-[\w-]+\.woff2$/
  return {
    name: 'kurio:preload-critical-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        return Object.keys(ctx.bundle ?? {})
          .filter((file) => CRITICAL.test(file))
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
              href: `/${file}`,
            },
            injectTo: 'head' as const,
          }))
      },
    },
  }
}

export default defineConfig(({ mode, command }) => ({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    preloadCriticalFonts(),
    dropMockServiceWorker(loadEnv(mode, process.cwd(), 'VITE_').VITE_ENABLE_MOCKS === 'true'),
    process.env.PREVIEW_HTTPS === 'true' && basicSsl(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      ...(command === 'build' && {
        tldts: path.resolve(import.meta.dirname, './src/mocks/vendor/tldts-lite.ts'),
      }),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'zod', test: /node_modules[/\\]zod[/\\]|src[/\\]lib[/\\]zod-config/ }],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    css: false,

    server: { deps: { inline: [/socket\.io-client/, /engine\.io-client/] } },
    alias: { ws: path.resolve(import.meta.dirname, './src/test/ws-global.ts') },
    coverage: {
      provider: 'v8',
      include: [
        'src/lib/**',
        'src/contracts/**',
        'src/mocks/**',
        'src/realtime/**',
        'src/features/auth/**/*.ts',
        'src/features/catalog/**/*.ts',
        'src/features/nft/**/*.ts',
        'src/features/favorites/**/*.ts',
        'src/features/cart/**/*.ts',
        'src/features/checkout/**/*.ts',
        'src/features/orders/**/*.ts',
        'src/features/profile/**/*.ts',
        'src/features/wallets/**/*.ts',
      ],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/routeTree.gen.ts',
        'src/test/**',

        'src/mocks/browser.ts',
        'src/mocks/domain/avatar-browser.ts',

        'src/mocks/test/**',

        'src/realtime/index.ts',
        'src/features/auth/index.ts',
        'src/features/catalog/index.ts',
        'src/features/nft/index.ts',
        'src/features/favorites/index.ts',
        'src/features/cart/index.ts',
        'src/features/checkout/index.ts',
        'src/features/orders/index.ts',
        'src/features/profile/index.ts',
        'src/features/wallets/index.ts',
        'src/features/checkout/test-fixtures.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
}))
