import type { Page } from '@playwright/test'

interface ShiftStore {
  total: number
}

export async function trackLayoutShifts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const store: ShiftStore = { total: 0 }
    Object.assign(window, { __layoutShifts: store })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
        if (!shift.hadRecentInput) store.total += shift.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

export async function readLayoutShifts(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __layoutShifts: ShiftStore }).__layoutShifts.total,
  )
}

export async function pageHeight(page: Page, selector: string): Promise<number> {
  return page
    .locator(selector)
    .first()
    .evaluate((element) => element.getBoundingClientRect().height)
}
