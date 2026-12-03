import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotFound } from './NotFound'
import { renderWithRouter } from '@/test/render-with-router'
import { normalizeAxiosError, type ApiError } from '@/lib/http/api-error'
import { RouteError } from './RouteError'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('RouteError', () => {
  it('logs the underlying error for diagnosis', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new Error('falha de rede')

    await renderWithRouter(<RouteError error={error} reset={vi.fn()} />)
    await screen.findByRole('alert')

    expect(consoleError).toHaveBeenCalledWith(expect.any(String), error)
  })

  it('never logs the request credentials carried by a failed HTTP call', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const config = {
      headers: new AxiosHeaders({ Authorization: 'Bearer secret-token' }),
      data: JSON.stringify({ password: 'hunter2' }),
    }
    const error = normalizeAxiosError(new AxiosError('failed', 'ERR_BAD_REQUEST', config))

    await renderWithRouter(<RouteError error={error} reset={vi.fn()} />)
    await screen.findByRole('alert')

    const logged = consoleError.mock.calls.flat()
    const cause = logged.find((value): value is ApiError => value instanceof Error)?.cause
    expect(cause).not.toHaveProperty('config')
    expect(String(cause)).not.toMatch(/secret-token|hunter2/)
  })

  it('uses neutral copy that does not blame the connection', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await renderWithRouter(<RouteError error={new TypeError('x is undefined')} reset={vi.fn()} />)

    const alert = await screen.findByRole('alert')
    expect(alert).not.toHaveTextContent(/conexão/i)
    expect(alert).toHaveTextContent('Não foi possível carregar esta página.')
  })

  it('shares the heading and body type tokens with the 404 page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await renderWithRouter(<RouteError error={new Error('x')} reset={vi.fn()} />)
    const errorHeading = await screen.findByRole('heading', { level: 1 })
    const errorBody = errorHeading.nextElementSibling
    const { container } = await renderWithRouter(<NotFound />)
    const notFoundHeading = await within(container).findByRole('heading', { level: 1 })

    expect(errorHeading.className).toBe(notFoundHeading.className)
    expect(errorBody?.className).toBe(notFoundHeading.nextElementSibling?.className)
  })

  it('shows a pt-BR message without leaking the error details', async () => {
    await renderWithRouter(
      <RouteError error={new Error('SELECT * FROM secrets')} reset={vi.fn()} />,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado')
    expect(screen.queryByText(/SELECT/)).not.toBeInTheDocument()
  })

  it('retries by resetting the boundary and invalidating the router', async () => {
    const user = userEvent.setup()
    const reset = vi.fn()
    const { router } = await renderWithRouter(
      <RouteError error={new Error('boom')} reset={reset} />,
    )
    const invalidate = vi.spyOn(router, 'invalidate').mockResolvedValue(undefined)

    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    expect(reset).toHaveBeenCalledTimes(1)
    expect(invalidate).toHaveBeenCalledTimes(1)
  })
})
