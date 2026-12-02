import axios, { type AxiosRequestConfig } from 'axios'
import type * as z from 'zod'
import { env } from '@/lib/env'
import { schemaMismatchError } from './api-error'
import { attachInterceptors } from './interceptors'
import { emitSessionExpired } from './session-events'

/** Timeout padrão das requisições (ARCHITECTURE.md §7). */
export const HTTP_TIMEOUT_MS = 10_000

/**
 * Origem do token e do guestId. Registrada pelo módulo de sessão (Passo 7) com getters simples:
 * o cliente HTTP não lê React nem `localStorage` por conta própria.
 */
export interface AuthProvider {
  getToken: () => string | null
  getGuestId: () => string | null
}

let authProvider: AuthProvider = { getToken: () => null, getGuestId: () => null }

export function setAuthProvider(provider: AuthProvider): void {
  authProvider = provider
}

/** Instância única do Axios. Falhas chegam sempre como `ApiError` (ver interceptors). */
export const http = axios.create({
  baseURL: env.VITE_API_BASE_URL,
  timeout: HTTP_TIMEOUT_MS,
})

attachInterceptors(http, {
  getToken: () => authProvider.getToken(),
  getGuestId: () => authProvider.getGuestId(),
  onSessionExpired: emitSessionExpired,
})

/**
 * Faz a requisição e valida o corpo 2xx com o schema Zod. O tipo de retorno vem do schema: nunca
 * `any`. `config.signal` (o `AbortSignal` do TanStack Query) segue direto para o Axios. Corpo fora
 * do contrato → `ApiError { kind: 'schema', code: 'SCHEMA_MISMATCH' }`.
 */
export async function request<S extends z.ZodType>(
  schema: S,
  config: AxiosRequestConfig,
): Promise<z.output<S>> {
  const response = await http.request<unknown>(config)
  const parsed = schema.safeParse(response.data)
  if (!parsed.success) throw schemaMismatchError(parsed.error, response)
  return parsed.data
}

/** Para respostas sem corpo (204): logout, desconexão de carteira, troca de senha. */
export async function requestNoContent(config: AxiosRequestConfig): Promise<void> {
  await http.request<unknown>(config)
}
