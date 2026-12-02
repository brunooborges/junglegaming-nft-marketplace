import { HttpResponse, delay, http, type HttpHandler } from 'msw'
import type * as z from 'zod'
import { uuid } from '@/lib/ids'
import { apiPath } from '@/mocks/config'
import { REPORT_INPUT, fieldErrorsFromZod } from '@/mocks/util/field-errors'
import { MockHttpError, errorBody, httpError } from '@/mocks/util/http-error'
import type { MockApp } from '@/mocks/app'
import { resolveAuth, type AuthContext, type AuthMode } from '@/mocks/auth/resolve-auth'

/**
 * Embrulho comum das rotas (ordem de ARCHITECTURE.md §13):
 * request-id → bloqueio de rede (`offline`) → latência → bloqueios dos cenários (5xx…) →
 * lock + manutenção preguiçosa + auth + corpo da rota → liberação do lock + atraso posterior
 * (`timeout-after-create`) → erros de domínio em envelope → eco de `X-Request-Id`.
 */

export interface RouteContext {
  app: MockApp
  request: Request
  params: Record<string, string | readonly string[] | undefined>
  url: URL
  requestId: string
  auth: AuthContext
  nowMs: number
  /** Corpo JSON; JSON ilegível → 400 `VALIDATION_ERROR`. */
  json: () => Promise<unknown>
  /** Como `json`, mas um corpo ausente ou vazio vale `{}`. */
  optionalJson: () => Promise<unknown>
  /** Parâmetro de caminho como string. */
  param: (name: string) => string
}

export interface RouteResult {
  status?: number
  body?: unknown
  headers?: Record<string, string>
  /** Resposta enviada só depois deste atraso, com o lock já liberado. */
  postDelayMs?: number
}

export interface RouteOptions {
  auth?: AuthMode
  /** Validação do corpo 2xx (só em DEV/teste). */
  schema?: z.ZodType
}

type RouteFn = (ctx: RouteContext) => Promise<RouteResult> | RouteResult
export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'all'

function buildResponse(result: RouteResult, requestId: string): Response {
  const headers = { ...result.headers, 'X-Request-Id': requestId }
  const status = result.status ?? 200
  if (status === 204 || result.body === undefined)
    return new HttpResponse(null, { status, headers })
  return HttpResponse.json(result.body, { status, headers })
}

function errorResponse(error: MockHttpError, requestId: string): Response {
  const headers: Record<string, string> = { 'X-Request-Id': requestId }
  if (error.retryAfterMs !== undefined) {
    headers['Retry-After'] = String(Math.ceil(error.retryAfterMs / 1000))
  }
  return HttpResponse.json(errorBody(error, requestId), { status: error.status, headers })
}

function internalError(error: unknown, routeId: string, requestId: string): Response {
  console.error(`[mock] erro inesperado em ${routeId}`, error)
  return errorResponse(new MockHttpError(500, 'INTERNAL_ERROR'), requestId)
}

/** Manutenção preguiçosa: uma falha aqui é registrada, mas não derruba a requisição. */
function runUpkeep(app: MockApp): void {
  try {
    app.upkeep()
  } catch (error: unknown) {
    console.error('[mock] manutenção (liquidação/conexões) falhou', error)
  }
}

/** Corpo opcional: ausente ou vazio vale `{}`; JSON ilegível → 400. */
async function readOptionalJson(request: Request): Promise<unknown> {
  const text = await request.text()
  if (text.trim() === '') return {}
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { _: [{ code: 'INVALID_FORMAT', message: 'Corpo JSON inválido.' }] },
    })
  }
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { _: [{ code: 'INVALID_FORMAT', message: 'Corpo JSON inválido.' }] },
    })
  }
}

export function route(
  app: MockApp,
  method: HttpMethod,
  path: string,
  routeId: string,
  fn: RouteFn,
  options: RouteOptions = {},
): HttpHandler {
  const isControl = routeId.startsWith('MOCK-')
  const mode = options.auth ?? 'none'
  const register = http[method]

  return register(apiPath(path), async ({ request, params }) => {
    const requestId = request.headers.get('X-Request-Id') ?? uuid()
    const info = { method: request.method, routeId }
    try {
      const gate = isControl ? undefined : app.scenarios.gateFor(info)
      if (gate === 'network') return HttpResponse.error()
      const latencyMs = isControl ? 0 : app.scenarios.latencyFor(info)
      if (app.options.latency === 'real' && latencyMs > 0) await delay(latencyMs)
      if (gate) throw gate

      const result = await app.lock.run(async () => {
        const nowMs = Date.now()
        if (!isControl) runUpkeep(app)
        const auth = resolveAuth(app.db.read(), request.headers, mode, nowMs)
        // Falhas do recurso (favoritar, conectar carteira) só valem para quem passou na autenticação.
        const late = isControl ? undefined : app.scenarios.gateFor(info, 'late')
        if (late instanceof MockHttpError) throw late
        const ctx: RouteContext = {
          app,
          request,
          params,
          url: new URL(request.url),
          requestId,
          auth,
          nowMs,
          json: () => readJson(request),
          optionalJson: () => readOptionalJson(request),
          param: (name) => String(params[name] ?? ''),
        }
        return fn(ctx)
      })

      if (result.postDelayMs !== undefined && app.options.latency === 'real') {
        await delay(result.postDelayMs)
      }
      if (app.options.validateResponses && options.schema && (result.status ?? 200) < 300) {
        const checked = options.schema.safeParse(result.body)
        if (!checked.success) {
          console.error(
            `[mock] resposta de ${routeId} fora do contrato`,
            fieldErrorsFromZod(checked.error),
          )
          return errorResponse(new MockHttpError(500, 'INTERNAL_ERROR'), requestId)
        }
      }
      return buildResponse(result, requestId)
    } catch (error: unknown) {
      return error instanceof MockHttpError
        ? errorResponse(error, requestId)
        : internalError(error, routeId, requestId)
    }
  })
}

/** Corpo validado por um schema Zod; falha → 400 com `fieldErrors` por campo. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const parsed = schema.safeParse(body, REPORT_INPUT)
  if (!parsed.success) {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: fieldErrorsFromZod(parsed.error),
    })
  }
  return parsed.data
}
