import {
  AuthResponseSchema,
  MergeResultSchema,
  type AuthResponse,
  type LoginRequest,
  type MergeResult,
  type RegisterRequest,
} from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'

export function register(body: RegisterRequest): Promise<AuthResponse> {
  return request(AuthResponseSchema, { method: 'POST', url: '/auth/register', data: body })
}

export function login(body: LoginRequest): Promise<AuthResponse> {
  return request(AuthResponseSchema, { method: 'POST', url: '/auth/login', data: body })
}

export function fetchSession(signal?: AbortSignal): Promise<AuthResponse> {
  return request(AuthResponseSchema, { method: 'GET', url: '/auth/session', signal })
}

export function logout(token?: string): Promise<void> {
  return requestNoContent({
    method: 'POST',
    url: '/auth/logout',
    ...(token === undefined ? {} : { headers: { Authorization: `Bearer ${token}` } }),
  })
}

export function mergeGuestCart(): Promise<MergeResult> {
  return request(MergeResultSchema, { method: 'POST', url: '/cart/merge' })
}

export interface AuthApi {
  register: typeof register
  login: typeof login
  fetchSession: typeof fetchSession
  logout: typeof logout
  mergeGuestCart: typeof mergeGuestCart
}

export const authApi: AuthApi = { register, login, fetchSession, logout, mergeGuestCart }
