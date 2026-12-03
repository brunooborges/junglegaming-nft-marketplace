import { isAuthPath, isKnownPath } from './paths'

const MAX_REDIRECT_LENGTH = 2048
const FALLBACK = '/'

const PROBE_ORIGIN = 'http://x.invalid'
// eslint-disable-next-line no-control-regex -- justamente para rejeitar caracteres de controle
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

export function pathnameOf(href: string): string {
  return new URL(href, PROBE_ORIGIN).pathname
}

export function sanitizeRedirect(
  raw: unknown,
  isKnownRoute: (pathname: string) => boolean = isKnownPath,
): string {
  if (typeof raw !== 'string') return FALLBACK
  if (raw.length === 0 || raw.length > MAX_REDIRECT_LENGTH) return FALLBACK
  if (!raw.startsWith('/') || raw.startsWith('//')) return FALLBACK
  if (raw.includes('\\') || CONTROL_CHARACTERS.test(raw)) return FALLBACK

  let url: URL
  try {
    url = new URL(raw, PROBE_ORIGIN)
  } catch {
    return FALLBACK
  }
  if (url.origin !== PROBE_ORIGIN) return FALLBACK

  if (url.pathname.startsWith('//') || url.pathname.startsWith('/\\')) return FALLBACK
  if (isAuthPath(url.pathname) || !isKnownRoute(url.pathname)) return FALLBACK
  return `${url.pathname}${url.search}${url.hash}`
}
