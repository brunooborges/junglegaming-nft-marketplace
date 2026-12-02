import { rmSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * `public/mockServiceWorker.js` é copiado para todo build; só o build de demonstração (mocks) o usa.
 * Em produção ele é removido do `dist`: nenhum artefato do MSW chega ao público.
 */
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

export default defineConfig(({ mode }) => ({
  plugins: [
    // O plugin do roteador precisa vir ANTES do plugin do React.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    dropMockServiceWorker(loadEnv(mode, process.cwd(), 'VITE_').VITE_ENABLE_MOCKS === 'true'),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    css: false,
    // `socket.io-client` (build Node) abre o socket com o pacote `ws`, que o MSW não vê. Inlined, o
    // alias abaixo troca `ws` pela classe global `WebSocket` (a interceptada), como no navegador.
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
      ],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/routeTree.gen.ts',
        'src/test/**',
        // Sem teste de unidade: dependem do navegador (Service Worker, canvas) e rodam no e2e.
        'src/mocks/browser.ts',
        'src/mocks/domain/avatar-browser.ts',
        // Infraestrutura de testes.
        'src/mocks/test/**',
        // Barris de reexportação, sem lógica.
        'src/realtime/index.ts',
        'src/features/auth/index.ts',
        'src/features/catalog/index.ts',
        'src/features/nft/index.ts',
        'src/features/favorites/index.ts',
        'src/features/cart/index.ts',
        'src/features/checkout/index.ts',
        'src/features/orders/index.ts',
        'src/features/checkout/test-fixtures.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
}))
