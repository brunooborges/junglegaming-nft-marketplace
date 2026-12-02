export type Viewport = 'desktop' | 'mobile'

/**
 * O jsdom não tem `matchMedia` funcional: o teste escolhe desktop (>= 768 px) ou mobile. Qualquer
 * media query com `min-width` responde como o desktop.
 */
export function setViewport(viewport: Viewport): void {
  window.matchMedia = (query: string) =>
    ({
      matches: viewport === 'desktop' && query.includes('min-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList
}
