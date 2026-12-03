import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mswHttp, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { SCENARIO_IDS } from '@/contracts/mock-control'
import { setupMockServer } from '@/mocks/test/server'
import { DevScenarios } from './DevScenarios'
import { ScenarioPanel } from './ScenarioPanel'

const kit = setupMockServer()

async function openPanel(onReset: () => void = () => undefined) {
  const user = userEvent.setup()
  render(<ScenarioPanel onReset={onReset} />)
  await user.click(screen.getByRole('button', { name: 'Cenários do mock' }))
  const region = await screen.findByRole('region', { name: 'Cenários do mock' })
  await within(region).findByRole('checkbox', { name: 'slow' })
  return { user, region }
}

describe('ScenarioPanel', () => {
  it('starts collapsed and does not call the mock server until it is opened', () => {
    const spy = vi.fn()
    kit.server.use(
      mswHttp.get('*/__mock/state', () => {
        spy()
        return HttpResponse.json({})
      }),
    )
    render(<ScenarioPanel />)

    expect(screen.getByRole('button', { name: 'Cenários do mock' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByRole('region', { name: 'Cenários do mock' })).not.toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })

  it('lists every available scenario except the implicit default, none checked at first', async () => {
    const { region } = await openPanel()

    const boxes = within(region).getAllByRole('checkbox')
    expect(boxes.map((box) => (box as HTMLInputElement).name)).toEqual(
      SCENARIO_IDS.filter((id) => id !== 'default'),
    )
    expect(boxes.every((box) => !(box as HTMLInputElement).checked)).toBe(true)
    expect(within(region).getByText(/Padrão \(nenhum cenário ativo\)/)).toBeInTheDocument()
  })

  it('reflects scenarios already active on the server', async () => {
    kit.app.control.setScenarios(['slow', 'payment-declined'])
    const { region } = await openPanel()

    expect(within(region).getByRole('checkbox', { name: 'slow' })).toBeChecked()
    expect(within(region).getByRole('checkbox', { name: 'payment-declined' })).toBeChecked()
    expect(within(region).getByRole('checkbox', { name: 'offline' })).not.toBeChecked()
  })

  it('activates and deactivates a scenario through PUT /__mock/scenarios', async () => {
    const { user, region } = await openPanel()

    await user.click(within(region).getByRole('checkbox', { name: 'http-500' }))
    await waitFor(() => {
      expect(kit.app.control.state().scenarios).toEqual(['http-500'])
    })
    expect(within(region).getByRole('checkbox', { name: 'http-500' })).toBeChecked()

    await user.click(within(region).getByRole('checkbox', { name: 'http-500' }))
    await waitFor(() => {
      expect(kit.app.control.state().scenarios).toEqual([])
    })
    expect(within(region).getByRole('checkbox', { name: 'http-500' })).not.toBeChecked()
  })

  it('toggles with the keyboard (Space on a focused checkbox)', async () => {
    const { user, region } = await openPanel()

    within(region).getByRole('checkbox', { name: 'slow' }).focus()
    await user.keyboard(' ')

    await waitFor(() => {
      expect(kit.app.control.state().scenarios).toEqual(['slow'])
    })
  })

  it('keeps keyboard focus on the checkbox while the request is in flight and ignores extra toggles', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const puts = vi.fn()
    kit.server.use(
      mswHttp.put('*/__mock/scenarios', async () => {
        puts()
        await gate
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, region } = await openPanel()
    const box = within(region).getByRole('checkbox', { name: 'slow' })

    box.focus()
    await user.keyboard(' ')
    await waitFor(() => {
      expect(box).toHaveAttribute('aria-disabled', 'true')
    })
    await user.keyboard(' ')

    expect(box).not.toBeDisabled()
    expect(box).toHaveFocus()
    expect(within(region).getByRole('button', { name: 'Restaurar dados' })).not.toBeDisabled()
    expect(puts).toHaveBeenCalledTimes(1)

    release()
    await waitFor(() => {
      expect(box).toHaveAttribute('aria-disabled', 'false')
    })
    expect(box).toHaveFocus()
  })

  it('resets data keeping scenarios (MOCK-1) and then calls onReset', async () => {
    kit.app.control.setScenarios(['slow'])
    const onReset = vi.fn()
    const { user, region } = await openPanel(onReset)

    await user.click(within(region).getByRole('button', { name: 'Restaurar dados' }))

    await waitFor(() => {
      expect(onReset).toHaveBeenCalledTimes(1)
    })
    expect(kit.app.control.state().scenarios).toEqual(['slow'])
  })

  it('resets data and scenarios back to the default', async () => {
    kit.app.control.setScenarios(['slow', 'offline'])
    const onReset = vi.fn()
    const { user, region } = await openPanel(onReset)

    await user.click(within(region).getByRole('button', { name: 'Restaurar tudo (padrão)' }))

    await waitFor(() => {
      expect(onReset).toHaveBeenCalledTimes(1)
    })
    expect(kit.app.control.state().scenarios).toEqual([])
  })

  it('shows an alert when the mock server cannot be reached and offers a retry', async () => {
    kit.server.use(mswHttp.get('*/__mock/state', () => HttpResponse.error()))
    const user = userEvent.setup()
    render(<ScenarioPanel />)
    await user.click(screen.getByRole('button', { name: 'Cenários do mock' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível/)

    kit.server.resetHandlers()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('checkbox', { name: 'slow' })).toBeInTheDocument()
  })

  it('shows an alert and keeps the previous selection when a toggle fails', async () => {
    const { user, region } = await openPanel()
    kit.server.use(
      mswHttp.put('*/__mock/scenarios', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'x' }, { status: 500 }),
      ),
    )

    await user.click(within(region).getByRole('checkbox', { name: 'slow' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível/)
    expect(within(region).getByRole('checkbox', { name: 'slow' })).not.toBeChecked()
  })

  it('collapses with Escape and returns focus to the toggle button', async () => {
    const { user, region } = await openPanel()
    within(region).getByRole('checkbox', { name: 'slow' }).focus()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('region', { name: 'Cenários do mock' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cenários do mock' })).toHaveFocus()
  })
})

describe('ScenarioPanel placement and visibility', () => {
  it('renders in a portal on <body>, outside the page shell', () => {
    const { container } = render(<ScenarioPanel />)

    expect(container).toBeEmptyDOMElement()
    expect(document.body.querySelector('[data-dev-panel="scenarios"]')).toBeInTheDocument()
  })

  it('renders nothing when the visual-comparison opt-out is set in localStorage', () => {
    window.localStorage.setItem('kurio-dev-panel', 'hidden')
    try {
      render(<ScenarioPanel />)

      expect(screen.queryByRole('button', { name: 'Cenários do mock' })).not.toBeInTheDocument()
    } finally {
      window.localStorage.removeItem('kurio-dev-panel')
    }
  })
})

describe('DevScenarios', () => {
  it('renders nothing when the mocks flag is off (the panel chunk is not part of the build)', () => {
    const { container } = render(<DevScenarios />)

    expect(container).toBeEmptyDOMElement()
  })
})
