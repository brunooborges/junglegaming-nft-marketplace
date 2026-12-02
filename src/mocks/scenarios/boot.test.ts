import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApp, type MockApp } from '@/mocks/app'
import { createWindowMock, installWindowMock } from '@/mocks/control/window'
import { bootScenariosFromUrl } from './boot'

let app: MockApp

beforeEach(() => {
  app = createMockApp({ latency: 'none' })
})

afterEach(() => {
  app.dispose()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('bootScenariosFromUrl', () => {
  it('activates comma separated and repeated scenarios, then strips only the scenario param', async () => {
    window.history.replaceState(
      { k: 1 },
      '',
      '/nft/nft_001?scenario=slow,http-503&scenario=offline&q=aurora#topo',
    )

    await bootScenariosFromUrl(app)

    expect(app.scenarios.active()).toEqual(['slow', 'http-503', 'offline'])
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/nft/nft_001?q=aurora#topo',
    )
    expect(window.history.state).toEqual({ k: 1 })
  })

  it('ignores unknown ids with a warning and keeps the valid ones', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    window.history.replaceState(null, '', '/?scenario=slow,nao-existe, ')

    await bootScenariosFromUrl(app)

    expect(app.scenarios.active()).toEqual(['slow'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('nao-existe'))
  })

  it('an empty value (or default) returns to the default scenario', async () => {
    app.control.setScenarios(['slow'])
    window.history.replaceState(null, '', '/?scenario=')

    await bootScenariosFromUrl(app)

    expect(app.scenarios.active()).toEqual([])
    expect(window.location.search).toBe('')
  })

  it('keeps the persisted scenarios when every requested id is unknown, still stripping the param', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    app.control.setScenarios(['slow'])
    window.history.replaceState(null, '', '/?scenario=nao-existe,tambem-nao')

    await bootScenariosFromUrl(app)

    expect(app.scenarios.active()).toEqual(['slow'])
    expect(window.location.search).toBe('')
  })

  it('keeps the persisted scenarios when the URL has no scenario param', async () => {
    app.control.setScenarios(['slow'])
    window.history.replaceState(null, '', '/?q=x')

    await bootScenariosFromUrl(app)

    expect(app.scenarios.active()).toEqual(['slow'])
    expect(window.location.search).toBe('?q=x')
  })

  it('does not re-fire one-shots when the page reloads without the stripped param', async () => {
    window.history.replaceState(null, '', '/?scenario=price-changed')
    await bootScenariosFromUrl(app)
    expect(app.scenarios.consumeOneShot('price-changed')).toBe(true)

    await bootScenariosFromUrl(app)

    expect(app.scenarios.consumeOneShot('price-changed')).toBe(false)
  })
})

describe('window.__mock', () => {
  it('installs a ready control object whose operations act on the mock server', async () => {
    installWindowMock(app)
    const mock = window.__mock

    expect(mock?.ready).toBe(true)
    await mock?.setScenarios(['http-500'])
    expect((await mock?.state())?.scenarios).toEqual(['http-500'])
    const patched = await mock?.patchNft('nft_001', {
      editions: [{ id: 'nft_001-1of1', price: '5.00' }],
    })
    expect(patched?.editions[0]?.price).toBe('5.00')
    await mock?.expireSessions()
    await mock?.reset()
    expect(app.db.read().nfts.nft_001?.editions[0]?.price).toBe('4.20')
    expect(app.scenarios.active()).toEqual(['http-500'])
    await mock?.reset([])
    expect(app.scenarios.active()).toEqual([])
    await expect(mock?.settleOrder('ord_a_0001', { status: 'declined' })).rejects.toMatchObject({
      code: 'ORDER_NOT_PENDING',
    })
    await expect(mock?.disconnectConnection('wc_x')).rejects.toMatchObject({
      code: 'CONNECTION_NOT_FOUND',
    })
  })

  it('serializes operations through the lock', async () => {
    const mock = createWindowMock(app)

    await Promise.all([mock.setScenarios(['slow']), mock.setScenarios(['offline'])])

    expect(app.scenarios.active()).toEqual(['offline'])
  })
})
