import axios, { type AxiosRequestConfig } from 'axios'
import type * as z from 'zod'
import { env } from '@/lib/env'
import { schemaMismatchError } from './api-error'
import { attachInterceptors } from './interceptors'
import { emitSessionExpired } from './session-events'

export const HTTP_TIMEOUT_MS = 10_000

export interface AuthProvider {
  getToken: () => string | null
  getGuestId: () => string | null
}

let requestGate: Promise<unknown> = Promise.resolve()

export function holdRequestsUntil(gate: Promise<unknown>): void {
  requestGate = gate
}

export function requestsReleased(): Promise<unknown> {
  return requestGate
}

let authProvider: AuthProvider = { getToken: () => null, getGuestId: () => null }

export function setAuthProvider(provider: AuthProvider): void {
  authProvider = provider
}

export const http = axios.create({
  baseURL: env.VITE_API_BASE_URL,
  timeout: HTTP_TIMEOUT_MS,
})

attachInterceptors(http, {
  getToken: () => authProvider.getToken(),
  getGuestId: () => authProvider.getGuestId(),
  onSessionExpired: emitSessionExpired,
})

http.interceptors.request.use(async (config) => {
  await requestGate
  return config
})

export async function request<S extends z.ZodType>(
  schema: S,
  config: AxiosRequestConfig,
): Promise<z.output<S>> {
  const response = await http.request<unknown>(config)
  const parsed = schema.safeParse(response.data)
  if (!parsed.success) throw schemaMismatchError(parsed.error, response)
  return parsed.data
}

export async function requestNoContent(config: AxiosRequestConfig): Promise<void> {
  await http.request<unknown>(config)
}
