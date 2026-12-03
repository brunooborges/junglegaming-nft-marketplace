export type Viewport = 'desktop' | 'mobile'

export function setViewport(viewport: Viewport): void {
  window.matchMedia = (query: string) =>
    ({
      matches: viewport === 'desktop' && query.includes('min-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList
}
