import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'
import { boundaryConfigs } from './eslint.boundaries.js'

export default defineConfig(
  {
    ignores: [
      'dist',
      'coverage',
      'playwright-report',
      'test-results',
      // Auditoria Lighthouse (config CJS, script Node e relatórios gerados).
      'reports',
      'scripts',
      'lighthouserc.cjs',
      'src/routeTree.gen.ts',
      'public/mockServiceWorker.js',
      // Capturas e scripts de apoio dos agentes (não são código do produto).
      '.claude',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/**/*.tsx'],
    // `*test-utils.tsx`: helpers de teste (componente auxiliar + função de render), fora do HMR.
    ignores: ['src/components/ui/**', 'src/routes/**', 'src/**/*test-utils.tsx'],
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      'react-refresh/only-export-components': ['error', { allowConstantExport: true }],
    },
  },
  {
    // File routes do TanStack Router exportam `Route` e definem o componente localmente; o HMR
    // dessas rotas é feito pelo router-plugin (autoCodeSplitting), então a regra do
    // react-refresh não se aplica aqui (falso positivo mesmo com allowExportNames).
    files: ['src/routes/**/*.tsx'],
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // Configs em JS puro não estão em nenhum tsconfig: sem regras que exigem tipos.
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  // Fronteiras de import (ARCHITECTURE.md §4): ver eslint.boundaries.js.
  ...boundaryConfigs,
  {
    files: ['*.config.{js,ts}', 'e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
)
