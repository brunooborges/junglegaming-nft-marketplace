import { AxiosHeaders, isAxiosError, type AxiosInstance } from 'axios'
import { uuid } from '@/lib/ids'
import { normalizeAxiosError, type ApiError } from './api-error'
import type { SessionExpiredEvent } from './session-events'

export interface InterceptorDeps {
  /** Token da sessão atual (ou `null`). Registrado pelo módulo de sessão, nunca lido do React. */
  getToken: () => string | null
  /** Dono do carrinho visitante (ou `null`). */
  getGuestId: () => string | null
  onSessionExpired: (event: SessionExpiredEvent) => void
  createRequestId?: () => string
}

/**
 * ARCHITECTURE.md §5 item 6: só `SESSION_EXPIRED`, ou `UNAUTHENTICATED` em requisição que levava
 * token, expiram a sessão. Decisão por código, nunca só pelo status: `INVALID_CREDENTIALS` e
 * `INVALID_CURRENT_PASSWORD` também podem vir com 4xx e não são expiração. `sentToken` é o token
 * Bearer que a requisição levava (ou `null`) e vai no evento.
 */
export function sessionExpiredEventFor(
  error: ApiError,
  sentToken: string | null,
): SessionExpiredEvent | null {
  if (error.kind !== 'http') return null
  if (error.code === 'SESSION_EXPIRED') {
    return { code: 'SESSION_EXPIRED', requestId: error.requestId, token: sentToken }
  }
  if (error.code === 'UNAUTHENTICATED' && sentToken !== null) {
    return { code: 'UNAUTHENTICATED', requestId: error.requestId, token: sentToken }
  }
  return null
}

/** `http://`, `https://` e `//host` (URL relativa ao protocolo): o Axios os usa sem o baseURL. */
const ABSOLUTE_URL = /^(?:[a-z][a-z\d+\-.]*:)?\/\//i

function currentOrigin(): string {
  return typeof window === 'undefined' ? 'http://localhost' : window.location.origin
}

/**
 * Credenciais (Authorization, X-Guest-Id) só vão para a API: URL relativa (o Axios a combina com o
 * `baseURL`) ou absoluta de mesma origem que o `baseURL`. Nunca para terceiros.
 */
export function targetsApi(config: {
  url?: string | undefined
  baseURL?: string | undefined
}): boolean {
  const url = config.url ?? ''
  if (!ABSOLUTE_URL.test(url)) return true
  try {
    const origin = currentOrigin()
    return new URL(url, origin).origin === new URL(config.baseURL ?? '', origin).origin
  } catch {
    return false
  }
}

function bearerToken(headers: unknown): string | null {
  if (typeof headers !== 'object' || headers === null) return null
  const value = AxiosHeaders.from(headers as AxiosHeaders).get('Authorization')
  return typeof value === 'string' ? value.replace(/^Bearer\s+/i, '') : null
}

/** Instala os interceptors de requisição e resposta. Devolve a função que os remove. */
export function attachInterceptors(instance: AxiosInstance, deps: InterceptorDeps): () => void {
  const createRequestId = deps.createRequestId ?? uuid

  const requestId = instance.interceptors.request.use((config) => {
    if (targetsApi(config)) {
      const token = deps.getToken()
      if (token !== null && !config.headers.has('Authorization')) {
        config.headers.set('Authorization', `Bearer ${token}`)
      }
      const guestId = deps.getGuestId()
      if (guestId !== null && !config.headers.has('X-Guest-Id')) {
        config.headers.set('X-Guest-Id', guestId)
      }
    }
    if (!config.headers.has('X-Request-Id')) {
      config.headers.set('X-Request-Id', createRequestId())
    }
    return config
  })

  const response = instance.interceptors.response.use(undefined, (error: unknown) => {
    const apiError = normalizeAxiosError(error)
    const sentToken = isAxiosError(error) && error.config ? bearerToken(error.config.headers) : null
    const event = sessionExpiredEventFor(apiError, sentToken)
    if (event) {
      try {
        deps.onSessionExpired(event)
      } catch (handlerError: unknown) {
        console.error('[http] tratamento de sessionExpired falhou', handlerError)
      }
    }
    return Promise.reject(apiError)
  })

  return () => {
    instance.interceptors.request.eject(requestId)
    instance.interceptors.response.eject(response)
  }
}
