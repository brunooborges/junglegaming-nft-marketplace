import { AxiosHeaders, isAxiosError, type AxiosInstance } from 'axios'
import { uuid } from '@/lib/ids'
import { normalizeAxiosError, type ApiError } from './api-error'
import type { SessionExpiredEvent } from './session-events'

export interface InterceptorDeps {
  getToken: () => string | null

  getGuestId: () => string | null
  onSessionExpired: (event: SessionExpiredEvent) => void
  createRequestId?: () => string
}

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

const ABSOLUTE_URL = /^(?:[a-z][a-z\d+\-.]*:)?\/\//i

function currentOrigin(): string {
  return typeof window === 'undefined' ? 'http://localhost' : window.location.origin
}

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
