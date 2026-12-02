import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    // O plugin do roteador precisa vir ANTES do plugin do React.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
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
      include: ['src/lib/**', 'src/contracts/**', 'src/mocks/**'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/routeTree.gen.ts',
        'src/test/**',
        // Sem teste de unidade: dependem do navegador (Service Worker, canvas) e rodam no e2e.
        'src/mocks/browser.ts',
        'src/mocks/domain/avatar-browser.ts',
        // Infraestrutura de testes.
        'src/mocks/test/**',
      ],
      reporter: ['text', 'html'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
