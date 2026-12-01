import { afterEach, describe, expect, it, vi } from 'vitest'

async function loadHttp() {
  vi.resetModules()
  return (await import('./http')).http
}

describe('http instance', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('defaults baseURL to /api when VITE_API_BASE_URL is unset', async () => {
    vi.stubEnv('VITE_API_BASE_URL', undefined)

    const http = await loadHttp()

    expect(http.defaults.baseURL).toBe('/api')
  })

  it('uses VITE_API_BASE_URL when provided', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/v1')

    const http = await loadHttp()

    expect(http.defaults.baseURL).toBe('https://api.example.test/v1')
  })

  it('applies a 10 second timeout', async () => {
    const http = await loadHttp()

    expect(http.defaults.timeout).toBe(10_000)
  })
})
