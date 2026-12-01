import { beforeEach, describe, expect, it, vi } from 'vitest'

const start = vi.fn<() => Promise<void>>()

vi.mock('./browser', () => ({ worker: { start } }))

const { enableMocks } = await import('./enable')

describe('enableMocks', () => {
  beforeEach(() => {
    start.mockReset()
  })

  it('does not start the worker when mocks are disabled', async () => {
    await enableMocks(false)

    expect(start).not.toHaveBeenCalled()
  })

  it('starts the worker and waits for it before resolving', async () => {
    let releaseStart: () => void = () => undefined
    start.mockReturnValue(
      new Promise<void>((resolve) => {
        releaseStart = resolve
      }),
    )
    let resolved = false

    const pending = enableMocks(true).then(() => {
      resolved = true
    })
    await vi.waitFor(() => {
      expect(start).toHaveBeenCalledWith({ onUnhandledRequest: 'bypass' })
    })
    expect(resolved).toBe(false)

    releaseStart()
    await pending
    expect(resolved).toBe(true)
  })
})
