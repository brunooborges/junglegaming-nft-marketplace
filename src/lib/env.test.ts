import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseEnv } from './env'

describe('parseEnv', () => {
  it('defaults the API base URL to /api when unset', () => {
    expect(parseEnv({}).VITE_API_BASE_URL).toBe('/api')
  })

  it('defaults the API base URL to /api when empty or blank', () => {
    expect(parseEnv({ VITE_API_BASE_URL: '' }).VITE_API_BASE_URL).toBe('/api')
    expect(parseEnv({ VITE_API_BASE_URL: '   ' }).VITE_API_BASE_URL).toBe('/api')
  })

  it('keeps relative and absolute base URLs, trimmed', () => {
    expect(parseEnv({ VITE_API_BASE_URL: ' /v2 ' }).VITE_API_BASE_URL).toBe('/v2')
    expect(parseEnv({ VITE_API_BASE_URL: 'https://api.example.test/v1' }).VITE_API_BASE_URL).toBe(
      'https://api.example.test/v1',
    )
  })

  it.each(['api', 'ftp://x', 'javascript:alert(1)', '//evil.test'])(
    'rejects invalid base URL %j with a descriptive error',
    (value) => {
      expect(() => parseEnv({ VITE_API_BASE_URL: value })).toThrow(/VITE_API_BASE_URL/)
    },
  )

  it('turns VITE_ENABLE_MOCKS into a boolean that is true only for "true"', () => {
    expect(parseEnv({ VITE_ENABLE_MOCKS: 'true' }).VITE_ENABLE_MOCKS).toBe(true)
    expect(parseEnv({ VITE_ENABLE_MOCKS: 'false' }).VITE_ENABLE_MOCKS).toBe(false)
    expect(parseEnv({ VITE_ENABLE_MOCKS: '' }).VITE_ENABLE_MOCKS).toBe(false)
    expect(parseEnv({ VITE_ENABLE_MOCKS: 'TRUE' }).VITE_ENABLE_MOCKS).toBe(false)
    expect(parseEnv({}).VITE_ENABLE_MOCKS).toBe(false)
  })

  it('treats an empty VITE_SOCKET_URL as undefined', () => {
    expect(parseEnv({ VITE_SOCKET_URL: '' }).VITE_SOCKET_URL).toBeUndefined()
    expect(parseEnv({ VITE_SOCKET_URL: 'wss://rt.example.test' }).VITE_SOCKET_URL).toBe(
      'wss://rt.example.test',
    )
  })

  it('ignores unrelated variables such as MODE and DEV', () => {
    const parsed = parseEnv({ MODE: 'test', DEV: true, VITE_ENABLE_MOCKS: 'true' })

    expect(parsed).not.toHaveProperty('MODE')
    expect(parsed).not.toHaveProperty('DEV')
  })
})

describe('env singleton', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('reads import.meta.env at module load', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '/custom')
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true')
    vi.resetModules()

    const { env } = await import('./env')

    expect(env.VITE_API_BASE_URL).toBe('/custom')
    expect(env.VITE_ENABLE_MOCKS).toBe(true)
  })
})
