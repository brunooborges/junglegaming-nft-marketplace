import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const TARGET = process.argv.includes('--production') ? 'production' : 'local'
const REPORTS = path.join(
  ROOT,
  'reports',
  'lighthouse',
  ...(TARGET === 'production' ? ['production'] : []),
)
const FORM_FACTORS = ['mobile', 'desktop']
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo']
const METRICS = {
  lcp: 'largest-contentful-paint',
  cls: 'cumulative-layout-shift',
  tbt: 'total-blocking-time',
}

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...env },
  })
  return result.status ?? 1
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function readRuns(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json') && /^(lhr-|.*-report\.)/.test(name))
    .map((name) => JSON.parse(readFileSync(path.join(dir, name), 'utf8')))
    .filter((lhr) => lhr.categories && lhr.audits)
}

function summarize(runs) {
  const byUrl = new Map()
  for (const lhr of runs) {
    const key = new URL(lhr.requestedUrl).pathname
    byUrl.set(key, [...(byUrl.get(key) ?? []), lhr])
  }
  return [...byUrl.entries()].map(([url, group]) => ({
    url,
    runs: group.length,
    scores: Object.fromEntries(
      CATEGORIES.map((id) => [
        id,
        Math.round(median(group.map((l) => l.categories[id].score)) * 100),
      ]),
    ),
    lcpMs: Math.round(median(group.map((l) => l.audits[METRICS.lcp].numericValue))),
    cls: Number(median(group.map((l) => l.audits[METRICS.cls].numericValue)).toFixed(3)),
    tbtMs: Math.round(median(group.map((l) => l.audits[METRICS.tbt].numericValue))),
    lighthouseVersion: group[0].lighthouseVersion,
    protocol: group[0].audits['network-requests'].details?.items?.[0]?.protocol ?? '',
    userAgent: group[0].environment?.hostUserAgent ?? '',
  }))
}

const BUILD_ARGS = ['exec', 'vite', 'build', '--mode', 'mocks', '--outDir', 'dist-lighthouse']
if (TARGET === 'local' && run('pnpm', BUILD_ARGS) !== 0) {
  process.exit(1)
}

const summary = {}
for (const formFactor of FORM_FACTORS) {
  const dir = path.join(REPORTS, formFactor)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  run('pnpm', ['exec', 'lhci', 'autorun', '--config=./lighthouserc.cjs'], {
    LHCI_FORM_FACTOR: formFactor,
    LIGHTHOUSE_TARGET: TARGET,
    PREVIEW_HTTPS: 'true',
  })
  summary[formFactor] = summarize(readRuns(dir))
}

writeFileSync(path.join(REPORTS, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`)
const rows = FORM_FACTORS.flatMap((formFactor) =>
  summary[formFactor].map(
    (page) =>
      `| ${formFactor} | \`${page.url}\` | ${page.scores.performance} | ${page.scores.accessibility} | ${page.scores['best-practices']} | ${page.scores.seo} | ${page.lcpMs} | ${page.cls} | ${page.tbtMs} |`,
  ),
)
writeFileSync(
  path.join(REPORTS, 'summary.md'),
  [
    '| Perfil | Página | Perf | A11y | BP | SEO | LCP (ms) | CLS | TBT (ms) |',
    '| ------ | ------ | ---- | ---- | -- | --- | -------- | --- | -------- |',
    ...rows,
    '',
  ].join('\n'),
)
console.log(`\nMedianas gravadas em ${path.relative(ROOT, REPORTS)}/summary.md`)
