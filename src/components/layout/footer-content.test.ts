import { describe, expect, it } from 'vitest'
import { isKnownPath } from '@/lib/paths'
import { FOOTER_COLUMNS } from './footer-content'

describe('footer link targets', () => {
  it('points every in-app entry at a known route', () => {
    const targets = FOOTER_COLUMNS.flatMap((column) =>
      column.entries.flatMap((entry) => (entry.to === undefined ? [] : [String(entry.to)])),
    )

    expect(targets.length).toBeGreaterThan(0)
    for (const target of targets) expect(isKnownPath(target), target).toBe(true)
  })
})
