import { AxiosHeaders, isAxiosError, isCancel, type AxiosResponse } from 'axios'
import * as z from 'zod'
import {
  ErrorCodeSchema,
  FieldErrorsSchema,
  type ClientErrorCode,
  type ErrorCode,
  type FieldErrors,
} from '@/contracts/errors'

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'aborted' | 'schema' | 'unknown'
export type ApiErrorCode = ErrorCode | ClientErrorCode

export interface ApiErrorInit {
  kind: ApiErrorKind
  code: ApiErrorCode
  message: string
  status?: number | undefined
  fieldErrors?: FieldErrors | undefined
  details?: Record<string, unknown> | undefined
  retryAfterMs?: number | undefined
  requestId?: string | undefined
  cause?: unknown
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly code: ApiErrorCode
  readonly status: number | undefined
  readonly fieldErrors: FieldErrors | undefined
  readonly details: Record<string, unknown> | undefined
  readonly retryAfterMs: number | undefined
  readonly requestId: string | undefined

  constructor(init: ApiErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause })
    this.name = 'ApiError'
    this.kind = init.kind
    this.code = init.code
    this.status = init.status
    this.fieldErrors = init.fieldErrors
    this.details = init.details
    this.retryAfterMs = init.retryAfterMs
    this.requestId = init.requestId
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}

const DEFAULT_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  NETWORK_ERROR: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
  TIMEOUT: 'O servidor demorou demais para responder. Tente novamente.',
  ABORTED: 'Requisição cancelada.',
  SCHEMA_MISMATCH: 'O servidor enviou uma resposta inesperada. Tente novamente mais tarde.',
  SERVICE_UNAVAILABLE: 'Serviço temporariamente indisponível. Tente novamente em instantes.',
  INTERNAL_ERROR: 'Ocorreu um erro inesperado no servidor. Tente novamente.',
  NOT_FOUND: 'Recurso não encontrado.',
  FORBIDDEN: 'Você não tem permissão para acessar este recurso.',
}
const FALLBACK_MESSAGE = 'Não foi possível concluir a operação. Tente novamente.'

function defaultMessage(code: ApiErrorCode): string {
  return DEFAULT_MESSAGES[code] ?? FALLBACK_MESSAGE
}

const ServerErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().optional().catch(undefined),
    requestId: z.string().optional().catch(undefined),
    fieldErrors: FieldErrorsSchema.optional().catch(undefined),
    details: z.record(z.string(), z.unknown()).optional().catch(undefined),
    retryAfterMs: z.number().min(0).optional().catch(undefined),
  }),
})

function codeFromStatus(status: number): ApiErrorCode {
  if (status === 503) return 'SERVICE_UNAVAILABLE'
  if (status >= 500) return 'INTERNAL_ERROR'
  if (status === 404) return 'NOT_FOUND'
  if (status === 403) return 'FORBIDDEN'
  return 'UNKNOWN_ERROR'
}

function readHeader(headers: unknown, name: string): string | undefined {
  if (typeof headers !== 'object' || headers === null) return undefined
  const value = AxiosHeaders.from(headers as AxiosHeaders).get(name)
  if (typeof value === 'string') return value
  return typeof value === 'number' ? String(value) : undefined
}

function retryAfterFromHeader(headers: unknown): number | undefined {
  const value = readHeader(headers, 'retry-after')?.trim()
  return value !== undefined && /^\d+$/.test(value) ? Number(value) * 1000 : undefined
}

function fromResponse(response: AxiosResponse, requestHeaders: unknown, cause: unknown): ApiError {
  const parsed = ServerErrorBodySchema.safeParse(response.data)
  const body = parsed.success ? parsed.data.error : undefined
  const knownCode = ErrorCodeSchema.safeParse(body?.code)
  const code: ApiErrorCode = knownCode.success
    ? knownCode.data
    : body
      ? 'UNKNOWN_ERROR'
      : codeFromStatus(response.status)

  return new ApiError({
    kind: 'http',
    status: response.status,
    code,
    message: body?.message ?? defaultMessage(code),
    fieldErrors: body?.fieldErrors,
    details: body?.details,
    retryAfterMs: body?.retryAfterMs ?? retryAfterFromHeader(response.headers),
    requestId:
      body?.requestId ??
      readHeader(response.headers, 'x-request-id') ??
      readHeader(requestHeaders, 'x-request-id'),
    cause,
  })
}

function simple(
  kind: Exclude<ApiErrorKind, 'http' | 'schema'>,
  code: ClientErrorCode,
  requestHeaders: unknown,
  cause: unknown,
): ApiError {
  return new ApiError({
    kind,
    code,
    message: defaultMessage(code),
    requestId: readHeader(requestHeaders, 'x-request-id'),
    cause,
  })
}

const NETWORK_CODES: ReadonlySet<string> = new Set([
  'ERR_NETWORK',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
])

function isTimeoutCode(code: string | undefined, message: string): boolean {
  if (code === 'ETIMEDOUT') return true

  return code === 'ECONNABORTED' && !/^request aborted/i.test(message)
}

class TransportCause extends Error {
  readonly code: string | undefined

  constructor(source: Error & { code?: string | undefined }) {
    super(source.message)
    this.name = source.name
    this.code = source.code
    this.stack = `${source.name}: ${source.message}`
  }
}

function sanitizeCause(error: unknown): unknown {
  return isAxiosError(error) || isCancel(error) ? new TransportCause(error as Error) : error
}

export function normalizeAxiosError(error: unknown): ApiError {
  if (isApiError(error)) return error
  if (isCancel(error)) return simple('aborted', 'ABORTED', undefined, sanitizeCause(error))
  if (!isAxiosError(error)) return simple('unknown', 'UNKNOWN_ERROR', undefined, error)
  const cause = sanitizeCause(error)

  const requestHeaders = error.config?.headers
  if (error.response) return fromResponse(error.response, requestHeaders, cause)
  if (error.code === 'ECONNABORTED' && /^request aborted/i.test(error.message)) {
    return simple('aborted', 'ABORTED', requestHeaders, cause)
  }
  if (isTimeoutCode(error.code, error.message)) {
    return simple('timeout', 'TIMEOUT', requestHeaders, cause)
  }
  if (error.code !== undefined && NETWORK_CODES.has(error.code)) {
    return simple('network', 'NETWORK_ERROR', requestHeaders, cause)
  }
  return simple('unknown', 'UNKNOWN_ERROR', requestHeaders, cause)
}

const MAX_REPORTED_ISSUES = 20

export function schemaMismatchError(
  error: z.ZodError,
  response: Pick<AxiosResponse, 'status' | 'headers' | 'config'>,
): ApiError {
  return new ApiError({
    kind: 'schema',
    code: 'SCHEMA_MISMATCH',
    status: response.status,
    message: defaultMessage('SCHEMA_MISMATCH'),
    details: {
      issues: error.issues.slice(0, MAX_REPORTED_ISSUES).map((issue) => ({
        path: issue.path.map(String).join('.'),
        code: issue.code,
        message: issue.message,
      })),
    },
    requestId:
      readHeader(response.headers, 'x-request-id') ??
      readHeader(response.config.headers, 'x-request-id'),
    cause: error,
  })
}
