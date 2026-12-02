/*
 * Fronteiras de import (ARCHITECTURE.md §4).
 *
 * `no-restricted-imports` e `no-restricted-syntax` só admitem UMA configuração por arquivo (o último
 * bloco que casa vence), então cada pasta tem um bloco abaixo que repete as regras que lhe
 * cabem. Onde dois blocos casam o mesmo arquivo (features/ e os blocos por profundidade), o
 * último vence.
 *
 * Isentos: `src/main.tsx` (único lugar que pode carregar `@/mocks/enable`, por `import()` dinâmico
 * atrás de `import.meta.env.VITE_ENABLE_MOCKS === 'true'`) e `src/test/**` (helpers de teste).
 * Testes dentro das pastas (`*.test.ts`) seguem as regras da pasta, exceto os de `features/`, `routes/`,
 * `app/` e `realtime/`, que podem importar `@/mocks/test/**` e `@/mocks/seed/constants` (MSW em Node).
 *
 * Padrões com prefixo `**` (asteriscos duplos e barra) casam também os caminhos relativos (`../x`);
 * `@/x` cobre o alias.
 */

const MOCKS_MESSAGE =
  'Dados fictícios ficam só em src/mocks. Apenas src/main.tsx o carrega, por import() dinâmico atrás de VITE_ENABLE_MOCKS.'
const noMocks = [
  { group: ['@/mocks', '@/mocks/**', '**/mocks', '**/mocks/**'], message: MOCKS_MESSAGE },
]

/**
 * Exceção para TESTES de integração das camadas de aplicação (Passo 7): o MSW em Node precisa do
 * kit `@/mocks/test/**` e das fixtures públicas (`@/mocks/seed/constants`, folha sem dependências, a
 * mesma que o e2e importa). Um `group` com `!` não serve: no estilo .gitignore, com a pasta-pai
 * `@/mocks` excluída nada dentro dela volta. Por isso a exceção é um `regex`: recusa `@/mocks` e
 * qualquer subcaminho, menos `test/**` e `seed/constants`, e todo caminho relativo até `mocks`.
 */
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

/**
 * @param {string | string[]} files
 * @param {{ patterns?: object[], syntax?: object[], ignores?: string[] }} options
 */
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

/** Código de aplicação comum: sem mocks (estático ou dinâmico) e sem internals de outra feature. */
const appRules = { patterns: [...noMocks, ...noFeatureInternals], syntax: [noDynamicMocks] }

/**
 * Dentro de `features/<x>/…` um import relativo que sobe até `features/` (ou além) sai da feature:
 * a pasta tem `d` níveis abaixo da feature, então `d` ou mais `../` saem. O alias `@/…` é a forma
 * de importar de fora da feature.
 */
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

/** Testes de integração: as mesmas regras, com o kit de mocks de teste liberado. */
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
  // Rotas, app e hooks: sem mocks; outra feature só pelo index.
  restrict('src/routes/**', appRules),
  restrict('src/app/**', appRules),
  restrict('src/hooks/**', appRules),
  // Arquivos soltos em src/ (vite-env.d.ts…), exceto main.tsx.
  restrict('src/*.{ts,tsx}', { ...appRules, ignores: ['src/main.tsx'] }),
  // features/: o alias `@/features/*/*` e os relativos que saem da feature.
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
  // Exceção explícita para testes de integração com MSW (depois dos blocos por pasta: o último vence).
  restrict(['src/routes/**/*.test.{ts,tsx}', 'src/app/**/*.test.{ts,tsx}'], testAppRules),
  restrict('src/features/**/*.test.{ts,tsx}', testAppRules),
  ...featureDepthBlocks(testAppRules, '*.test.{ts,tsx}'),
  restrict('src/realtime/**/*.test.{ts,tsx}', {
    patterns: [...noMocksExceptKit, ...noFeatures, ...noComponents],
    syntax: [noDynamicMocks],
  }),
]
