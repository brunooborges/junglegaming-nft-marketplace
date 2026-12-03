const PORT = 4175
const PRODUCTION_URL = 'https://junglegaming-fawn.vercel.app'
const formFactor = process.env.LHCI_FORM_FACTOR === 'desktop' ? 'desktop' : 'mobile'
const isProduction = process.env.LIGHTHOUSE_TARGET === 'production'
const baseUrl = isProduction
  ? (process.env.LIGHTHOUSE_BASE_URL ?? PRODUCTION_URL)
  : `https://localhost:${PORT}`
const outputDir = isProduction
  ? `./reports/lighthouse/production/${formFactor}`
  : `./reports/lighthouse/${formFactor}`
const chromeFlags = [
  '--no-sandbox',
  '--headless=new',
  '--disable-gpu',
  ...(isProduction ? [] : ['--ignore-certificate-errors']),
].join(' ')

module.exports = {
  ci: {
    collect: {
      numberOfRuns: 3,
      url: [`${baseUrl}/`, `${baseUrl}/nft/nft_001`],
      ...(isProduction
        ? {}
        : {
            startServerCommand: `pnpm exec vite preview --outDir dist-lighthouse --port ${PORT} --strictPort`,
            startServerReadyPattern: 'Local',
            startServerReadyTimeout: 60000,
          }),
      settings: {
        preset: formFactor === 'desktop' ? 'desktop' : undefined,
        chromeFlags,

        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['warn', { minScore: 0.9, aggregationMethod: 'median-run' }],
        'categories:accessibility': ['warn', { minScore: 0.95, aggregationMethod: 'median-run' }],
        'categories:best-practices': ['warn', { minScore: 0.95, aggregationMethod: 'median-run' }],
        'categories:seo': ['warn', { minScore: 0.9, aggregationMethod: 'median-run' }],
        'largest-contentful-paint': [
          'warn',
          { maxNumericValue: 2500, aggregationMethod: 'median' },
        ],
        'cumulative-layout-shift': ['warn', { maxNumericValue: 0.1, aggregationMethod: 'median' }],
        'total-blocking-time': ['warn', { maxNumericValue: 200, aggregationMethod: 'median' }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir,
      reportFilenamePattern: '%%PATHNAME%%-%%DATETIME%%-report.%%EXTENSION%%',
    },
  },
}
