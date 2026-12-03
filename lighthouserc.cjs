const PORT = 4175
const formFactor = process.env.LHCI_FORM_FACTOR === 'desktop' ? 'desktop' : 'mobile'
const outputDir = `./reports/lighthouse/${formFactor}`

module.exports = {
  ci: {
    collect: {
      numberOfRuns: 3,
      url: [`http://localhost:${PORT}/`, `http://localhost:${PORT}/nft/nft_001`],
      startServerCommand: `pnpm exec vite preview --port ${PORT} --strictPort`,
      startServerReadyPattern: 'Local',
      startServerReadyTimeout: 60000,
      settings: {
        preset: formFactor === 'desktop' ? 'desktop' : undefined,
        chromeFlags: '--no-sandbox --headless=new',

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
