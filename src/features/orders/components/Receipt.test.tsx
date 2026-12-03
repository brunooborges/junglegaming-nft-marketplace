import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { setupMockServer } from '@/mocks/test/server'
import { renderWithRouter } from '@/test/render-with-router'
import { fetchOrder } from '../api'
import { Receipt } from './Receipt'

const { identity } = setupMockServer()

describe('Receipt', () => {
  it('explains that the receipt is unavailable instead of rendering an empty body', async () => {
    identity.loginAs('a')
    const order = { ...(await fetchOrder('ord_a_0001')), receipt: null }

    await renderWithRouter(<Receipt order={order} variant="modal" titleId="recibo-titulo" />)

    const title = screen.getByRole('heading', { level: 1, name: 'Recibo indisponível' })
    expect(title).toHaveAttribute('id', 'recibo-titulo')
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível exibir o recibo')
    expect(screen.getByRole('link', { name: 'Continuar explorando' })).toBeVisible()
  })
})
