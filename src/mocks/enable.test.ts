import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: string[] = []
const start = vi.fn<() => Promise<void>>()
const fakeApp = { scheduleAll: vi.fn(() => calls.push('scheduleAll')) }
const bootScenariosFromUrl = vi.fn(() => {
  calls.push('boot')
  return Promise.resolve()
})
const installWindowMock = vi.fn(() => calls.push('install'))

vi.mock('./browser', () => ({ worker: { start }, app: fakeApp }))
vi.mock('./scenarios/boot', () => ({ bootScenariosFromUrl }))
vi.mock('./control/window', () => ({ installWindowMock }))

const { enableMocks } = await import('./enable')

describe('enableMocks', () => {
  beforeEach(() => {
    calls.length = 0
    start.mockReset()
    start.mockImplementation(() => {
      calls.push('start')
      return Promise.resolve()
    })
    bootScenariosFromUrl.mockClear()
    installWindowMock.mockClear()
  })

  it('does not start the worker when mocks are disabled', async () => {
    await enableMocks(false)

    expect(start).not.toHaveBeenCalled()
    expect(installWindowMock).not.toHaveBeenCalled()
  })

  it('waits for the worker before resolving', async () => {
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

  it('boots URL scenarios after the worker, re-arms timers and only then exposes window.__mock', async () => {
    await enableMocks(true)

    expect(calls).toEqual(['start', 'boot', 'scheduleAll', 'install'])
    expect(bootScenariosFromUrl).toHaveBeenCalledWith(fakeApp)
    expect(installWindowMock).toHaveBeenCalledWith(fakeApp)
  })
})
