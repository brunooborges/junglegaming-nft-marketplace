import {
  AuthResponseSchema,
  MergeResultSchema,
  type AuthResponse,
  type LoginRequest,
  type MergeResult,
  type RegisterRequest,
} from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'

/**
 * AUTH-1..4 (docs/contracts.md §4.1) e CART-7. `mergeGuestCart` mora aqui, não em `features/cart`,
 * para a sessão não depender de outra feature (evita o ciclo cart ↔ auth): o merge é um passo do
 * login, não uma ação do carrinho.
 */

export function register(body: RegisterRequest): Promise<AuthResponse> {
  return request(AuthResponseSchema, { method: 'POST', url: '/auth/register', data: body })
}

export function login(body: LoginRequest): Promise<AuthResponse> {
  return request(AuthResponseSchema, { method: 'POST', url: '/auth/login', data: body })
}

export function fetchSession(signal?: AbortSignal): Promise<AuthResponse> {
  return request(AuthResponseSchema, { method: 'GET', url: '/auth/session', signal })
}

/**
 * Idempotente no servidor (204 mesmo sem token); quem chama ignora falhas. `token` revoga uma
 * sessão específica: o logout limpa o estado local primeiro, então o Bearer atual já não existe.
 */
export function logout(token?: string): Promise<void> {
  return requestNoContent({
    method: 'POST',
    url: '/auth/logout',
    ...(token === undefined ? {} : { headers: { Authorization: `Bearer ${token}` } }),
  })
}

/** Usa o Bearer do usuário e o `X-Guest-Id` que o interceptor anexa. */
export function mergeGuestCart(): Promise<MergeResult> {
  return request(MergeResultSchema, { method: 'POST', url: '/cart/merge' })
}

/** As chamadas que o gerenciador de sessão precisa; os testes trocam partes por versões controladas. */
export interface AuthApi {
  register: typeof register
  login: typeof login
  fetchSession: typeof fetchSession
  logout: typeof logout
  mergeGuestCart: typeof mergeGuestCart
}

export const authApi: AuthApi = { register, login, fetchSession, logout, mergeGuestCart }
