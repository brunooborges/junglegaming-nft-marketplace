import { isAuthPath, isKnownPath } from './paths'

/** Tamanho máximo aceito para o parâmetro `redirect` (URLs maiores são lixo ou ataque). */
const MAX_REDIRECT_LENGTH = 2048
const FALLBACK = '/'
// Origem fictícia só para o `new URL` resolver o valor; se o resultado sair dela, não era interno.
const PROBE_ORIGIN = 'http://x.invalid'
// eslint-disable-next-line no-control-regex -- justamente para rejeitar caracteres de controle
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

/** Pathname de um caminho interno já saneado (`redirect`), sem query nem hash. */
export function pathnameOf(href: string): string {
  return new URL(href, PROBE_ORIGIN).pathname
}

/**
 * `redirect` aceita só caminho interno de uma rota conhecida (ARCHITECTURE.md §3): começa com `/`,
 * não com `//` nem `/\`, sem esquema, sem caracteres de controle nem barra invertida, na mesma
 * origem e com pathname conhecido. `/login` e `/register` são recusados (laço). Mantém search e
 * hash; qualquer outra coisa vira `/`.
 */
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
  // O `new URL` normaliza segmentos de ponto (`/.//x` → `//x`): o que sai dele também não pode
  // começar com `//` nem `/\`, senão o valor devolvido seria protocol-relative.
  if (url.pathname.startsWith('//') || url.pathname.startsWith('/\\')) return FALLBACK
  if (isAuthPath(url.pathname) || !isKnownRoute(url.pathname)) return FALLBACK
  return `${url.pathname}${url.search}${url.hash}`
}
