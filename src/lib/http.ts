import axios from 'axios'

/** Timeout padrão das requisições (ARCHITECTURE.md §7). */
export const HTTP_TIMEOUT_MS = 10_000

/**
 * Instância única do Axios. Interceptors (Authorization, X-Guest-Id,
 * X-Request-Id, normalização de erros em ApiError) entram no Passo 4.
 */
const DEFAULT_API_BASE_URL = '/api'

/** Um VITE_API_BASE_URL vazio (copiado do .env.example) também cai no padrão. */
function resolveBaseUrl(configured: string | undefined): string {
  const trimmed = configured?.trim()
  return trimmed === undefined || trimmed === '' ? DEFAULT_API_BASE_URL : trimmed
}

export const http = axios.create({
  baseURL: resolveBaseUrl(import.meta.env.VITE_API_BASE_URL),
  timeout: HTTP_TIMEOUT_MS,
})
