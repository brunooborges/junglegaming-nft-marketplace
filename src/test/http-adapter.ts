import axios, {
  AxiosError,
  AxiosHeaders,
  CanceledError,
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { isApiError, type ApiError } from '@/lib/http/api-error'
import { attachInterceptors, type InterceptorDeps } from '@/lib/http/interceptors'
import type { SessionExpiredEvent } from '@/lib/http/session-events'

export interface FakeResponseInit {
  status?: number
  data?: unknown
  headers?: Record<string, string>
}

function buildResponse(config: InternalAxiosRequestConfig, init: FakeResponseInit): AxiosResponse {
  return {
    data: init.data,
    status: init.status ?? 200,
    statusText: '',
    headers: new AxiosHeaders(init.headers),
    config,
    request: {},
  }
}

export function respondWith(init: FakeResponseInit): AxiosAdapter {
  return (config) => {
    const response = buildResponse(config, init)
    if (response.status >= 200 && response.status < 300) return Promise.resolve(response)
    const code = response.status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST'
    return Promise.reject(
      new AxiosError(
        `Request failed with status code ${response.status}`,
        code,
        config,
        response.request,
        response,
      ),
    )
  }
}

export function failWithNetworkError(): AxiosAdapter {
  return (config) => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK', config, {}))
}

export function failWithTimeout(code: 'ECONNABORTED' | 'ETIMEDOUT' = 'ECONNABORTED'): AxiosAdapter {
  return (config) => Promise.reject(new AxiosError('timeout exceeded', code, config, {}))
}

export function hangUntilAborted(): AxiosAdapter {
  return (config) =>
    new Promise((_resolve, reject) => {
      config.signal?.addEventListener?.('abort', () => {
        reject(new CanceledError(undefined, config, {}))
      })
    })
}

export function recordRequests(inner: AxiosAdapter): {
  adapter: AxiosAdapter
  requests: InternalAxiosRequestConfig[]
} {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = (config) => {
    requests.push(config)
    return inner(config)
  }
  return { adapter, requests }
}

export function errorBody(
  code: string,
  status: number,
  extra: Record<string, unknown> = {},
): { error: Record<string, unknown> } {
  return {
    error: {
      code,
      message: `mensagem para ${code}`,
      status,
      requestId: 'req-from-body',
      ...extra,
    },
  }
}

export interface Harness {
  instance: AxiosInstance
  expired: SessionExpiredEvent[]
  requests: ReturnType<typeof recordRequests>['requests']
}

export function setup(
  adapter: AxiosAdapter,
  deps: Partial<InterceptorDeps> = {},
  baseURL?: string,
): Harness {
  const expired: SessionExpiredEvent[] = []
  const recorded = recordRequests(adapter)
  const instance = axios.create({ adapter: recorded.adapter, baseURL })
  attachInterceptors(instance, {
    getToken: () => null,
    getGuestId: () => null,
    createRequestId: () => 'generated-id',
    onSessionExpired: (event) => expired.push(event),
    ...deps,
  })
  return { instance, expired, requests: recorded.requests }
}

export async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error: unknown) {
    if (isApiError(error)) return error
    throw error
  }
  throw new Error('expected the request to fail with an ApiError')
}
