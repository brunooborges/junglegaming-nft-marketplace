const MOCKS_MESSAGE =
  'Dados fictícios ficam só em src/mocks. Apenas src/main.tsx o carrega, por import() dinâmico atrás de VITE_ENABLE_MOCKS.'
const noMocks = [
  { group: ['@/mocks', '@/mocks/**', '**/mocks', '**/mocks/**'], message: MOCKS_MESSAGE },
]

const noMocksExceptKit = [
  {
    regex: '^(@/mocks($|/(?!test(/|$)|seed/constants$))|(\\.{1,2}/)+mocks($|/))',
    message: MOCKS_MESSAGE,
  },
]

const layer = (name, message) => [
  { group: [`@/${name}`, `@/${name}/**`, `**/${name}`, `**/${name}/**`], message },
]
const noFeatures = layer('features', 'Esta camada não pode importar features/.')
const noComponents = layer('components', 'Esta camada não pode importar components/.')
const noRealtime = layer('realtime', 'Esta camada não pode importar realtime/.')
const noRoutesAndApp = [
  ...layer('routes', 'lib/ não importa rotas.'),
  ...layer('app', 'lib/ não importa app/.'),
]

const FEATURE_INTERNALS_MESSAGE =
  'Importe outra feature só pelo index (@/features/x). Dentro da própria feature, use imports relativos.'
const noFeatureInternals = [
  { group: ['@/features/*/*', '**/features/*/*'], message: FEATURE_INTERNALS_MESSAGE },
]

const noReact = [
  {
    group: ['react', 'react/**', 'react-dom', 'react-dom/**'],
    message: 'lib/ e contracts/ não dependem de React.',
  },
]

const noDynamicMocks = {
  selector: 'ImportExpression[source.value=/mocks/]',
  message: MOCKS_MESSAGE,
}
const noDynamicFeatures = {
  selector: 'ImportExpression[source.value=/features/]',
  message: 'lib/ e contracts/ não carregam features/, nem dinamicamente.',
}

function restrict(files, { patterns = [], syntax = [], ignores = [] }) {
  return {
    files: Array.isArray(files) ? files : [files],
    ignores,
    rules: {
      'no-restricted-imports': ['error', { patterns }],
      'no-restricted-syntax': ['error', ...syntax],
    },
  }
}

const appRules = { patterns: [...noMocks, ...noFeatureInternals], syntax: [noDynamicMocks] }

const featureDepthBlocks = (rules, fileGlob) =>
  [1, 2, 3, 4, 5].map((depth) =>
    restrict(`src/features/${'*/'.repeat(depth)}${fileGlob}`, {
      ...rules,
      patterns: [
        ...rules.patterns,
        {
          regex: `^(\\.\\./){${String(depth)}}`,
          message:
            'Import relativo que sai da feature: use o alias (@/lib, @/components) ou o index da outra feature.',
        },
      ],
    }),
  )

const testAppRules = {
  patterns: [...noMocksExceptKit, ...noFeatureInternals],
  syntax: [noDynamicMocks],
}

const contractsOnlySiblings = {
  regex: '^(?!zod$|\\./[^/]+$)',
  message: 'contracts/ depende somente de zod e de arquivos da própria pasta (./x).',
}
const contractsTestImports = {
  regex: '^(?!zod$|vitest$|\\./[^/]+$)',
  message: 'Testes de contracts/ usam somente zod, vitest e arquivos da própria pasta.',
}

export const boundaryConfigs = [
  restrict('src/routes/**', appRules),
  restrict('src/app/**', appRules),
  restrict('src/hooks/**', appRules),

  restrict('src/*.{ts,tsx}', { ...appRules, ignores: ['src/main.tsx'] }),

  restrict('src/features/**', appRules),
  ...featureDepthBlocks(appRules, '*.{ts,tsx}'),
  restrict('src/realtime/**', {
    patterns: [...noMocks, ...noFeatures, ...noComponents],
    syntax: [noDynamicMocks],
  }),
  restrict('src/components/**', {
    patterns: [...noMocks, ...noFeatures],
    syntax: [noDynamicMocks],
  }),
  restrict('src/lib/**', {
    patterns: [
      ...noMocks,
      ...noReact,
      ...noFeatures,
      ...noComponents,
      ...noRealtime,
      ...noRoutesAndApp,
    ],
    syntax: [noDynamicMocks, noDynamicFeatures],
  }),
  restrict('src/contracts/**', {
    patterns: [contractsOnlySiblings],
    syntax: [noDynamicMocks, noDynamicFeatures],
    ignores: ['**/*.test.ts'],
  }),
  restrict('src/contracts/**/*.test.ts', {
    patterns: [contractsTestImports],
    syntax: [noDynamicMocks, noDynamicFeatures],
  }),
  restrict('src/mocks/**', {
    patterns: [...noFeatures, ...noComponents, ...noRealtime],
    syntax: [noDynamicFeatures],
  }),

  restrict(['src/routes/**/*.test.{ts,tsx}', 'src/app/**/*.test.{ts,tsx}'], testAppRules),
  restrict('src/features/**/*.test.{ts,tsx}', testAppRules),
  ...featureDepthBlocks(testAppRules, '*.test.{ts,tsx}'),
  restrict('src/realtime/**/*.test.{ts,tsx}', {
    patterns: [...noMocksExceptKit, ...noFeatures, ...noComponents],
    syntax: [noDynamicMocks],
  }),
]
