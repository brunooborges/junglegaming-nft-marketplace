import { describe, expect, it } from 'vitest'
import { ApiError, type ApiErrorInit } from '@/lib/http/api-error'
import { addToCartErrorMessage, isStockError } from './errors'

function apiError(init: Partial<ApiErrorInit> & Pick<ApiErrorInit, 'code'>): ApiError {
  return new ApiError({ kind: 'http', status: 409, message: 'mensagem do servidor', ...init })
}

describe('addToCartErrorMessage', () => {
  it('explains each stock and edition conflict by code', () => {
    expect(addToCartErrorMessage(apiError({ code: 'OUT_OF_STOCK' }))).toBe('Esta edição esgotou.')
    expect(addToCartErrorMessage(apiError({ code: 'EDITION_UNAVAILABLE' }))).toBe(
      'Esta edição não está disponível no momento.',
    )
    expect(addToCartErrorMessage(apiError({ code: 'NFT_NOT_FOUND', status: 404 }))).toBe(
      'Este NFT não está mais disponível.',
    )
    expect(addToCartErrorMessage(apiError({ code: 'EDITION_NOT_FOUND', status: 404 }))).toBe(
      'Este NFT não está mais disponível.',
    )
  })

  it('tells how many are already in the cart and the real limit (the smaller of stock and per-order cap)', () => {
    const error = apiError({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { available: 2, maxPerOrder: 5, inCart: 2 },
    })
    expect(addToCartErrorMessage(error)).toBe(
      'Você já tem 2 no carrinho e o máximo para esta edição é 2.',
    )
  })

  it('uses the per-order cap when it is the smaller limit and the cart is empty', () => {
    const error = apiError({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { available: 30, maxPerOrder: 10, inCart: 0 },
    })
    expect(addToCartErrorMessage(error)).toBe(
      'Quantidade acima do disponível: o máximo para esta edição é 10.',
    )
  })

  it('falls back when the details do not follow the contract', () => {
    expect(
      addToCartErrorMessage(
        apiError({ code: 'QUANTITY_EXCEEDS_AVAILABLE', details: { available: 'muitos' } }),
      ),
    ).toBe('Quantidade acima do disponível para esta edição.')
  })

  it('keeps the client message for network, timeout and server failures', () => {
    expect(
      addToCartErrorMessage(
        new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'Sem conexão.' }),
      ),
    ).toBe('Sem conexão.')
    expect(
      addToCartErrorMessage(
        apiError({ code: 'SERVICE_UNAVAILABLE', status: 503, message: 'Fora do ar.' }),
      ),
    ).toBe('Fora do ar.')
  })

  it('never shows the raw text of an unexpected 4xx or a non-API error', () => {
    const fallback = 'Não foi possível adicionar ao carrinho. Tente novamente.'
    expect(addToCartErrorMessage(apiError({ code: 'VALIDATION_ERROR', status: 400 }))).toBe(
      fallback,
    )
    expect(addToCartErrorMessage(new Error('boom'))).toBe(fallback)
    expect(addToCartErrorMessage('boom')).toBe(fallback)
  })
})

describe('isStockError', () => {
  it('is true for the three stock codes only', () => {
    expect(isStockError(apiError({ code: 'OUT_OF_STOCK' }))).toBe(true)
    expect(isStockError(apiError({ code: 'EDITION_UNAVAILABLE' }))).toBe(true)
    expect(isStockError(apiError({ code: 'QUANTITY_EXCEEDS_AVAILABLE' }))).toBe(true)
    expect(isStockError(apiError({ code: 'NFT_NOT_FOUND', status: 404 }))).toBe(false)
    expect(isStockError(new Error('x'))).toBe(false)
  })
})
