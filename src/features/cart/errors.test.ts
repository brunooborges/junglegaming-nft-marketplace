import { describe, expect, it } from 'vitest'
import { ApiError, type ApiErrorInit } from '@/lib/http/api-error'
import {
  addToCartErrorMessage,
  cartActionErrorMessage,
  couponErrorMessage,
  isStockError,
  shouldRefreshCart,
} from './errors'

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

  it('keeps the client message for network and timeout failures', () => {
    expect(
      addToCartErrorMessage(
        new ApiError({ kind: 'network', code: 'NETWORK_ERROR', message: 'Sem conexão.' }),
      ),
    ).toBe('Sem conexão.')
    expect(
      addToCartErrorMessage(
        new ApiError({ kind: 'timeout', code: 'TIMEOUT', message: 'Demorou demais.' }),
      ),
    ).toBe('Demorou demais.')
  })

  it('never shows the server text of a 5xx either', () => {
    expect(
      addToCartErrorMessage(
        apiError({ code: 'SERVICE_UNAVAILABLE', status: 503, message: 'stack: db-7 caiu' }),
      ),
    ).toBe('Não foi possível adicionar ao carrinho. Tente novamente.')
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

describe('cartActionErrorMessage', () => {
  it('explains a quantity above the stock with the real limit', () => {
    const error = apiError({
      code: 'QUANTITY_EXCEEDS_AVAILABLE',
      details: { available: 2, maxPerOrder: 5, inCart: 2 },
    })
    expect(cartActionErrorMessage(error)).toBe('Quantidade acima do disponível: o máximo é 2.')
    expect(cartActionErrorMessage(apiError({ code: 'QUANTITY_EXCEEDS_AVAILABLE' }))).toBe(
      'Quantidade acima do disponível para esta edição.',
    )
  })

  it('explains locked and missing lines', () => {
    expect(cartActionErrorMessage(apiError({ code: 'CART_ITEM_LOCKED' }))).toBe(
      'Este item está em processamento em um pedido e não pode ser alterado.',
    )
    expect(cartActionErrorMessage(apiError({ code: 'CART_ITEM_NOT_FOUND', status: 404 }))).toBe(
      'Este item já não está no carrinho.',
    )
  })

  it('falls back to the transport message for network failures and to a generic one otherwise', () => {
    const network = new ApiError({
      kind: 'network',
      code: 'NETWORK_ERROR',
      message: 'Sem conexão.',
    })
    expect(cartActionErrorMessage(network)).toBe('Sem conexão.')
    expect(cartActionErrorMessage(new Error('x'))).toBe(
      'Não foi possível atualizar o carrinho. Tente novamente.',
    )
    expect(cartActionErrorMessage(apiError({ code: 'FORBIDDEN', status: 403 }))).toBe(
      'Não foi possível atualizar o carrinho. Tente novamente.',
    )
  })

  it('refreshes the cart after stock, lock and missing-line conflicts only', () => {
    expect(shouldRefreshCart(apiError({ code: 'CART_ITEM_NOT_FOUND', status: 404 }))).toBe(true)
    expect(shouldRefreshCart(apiError({ code: 'CART_ITEM_LOCKED' }))).toBe(true)
    expect(shouldRefreshCart(apiError({ code: 'QUANTITY_EXCEEDS_AVAILABLE' }))).toBe(true)
    expect(shouldRefreshCart(apiError({ code: 'COUPON_INVALID', status: 400 }))).toBe(false)
    expect(shouldRefreshCart(new Error('x'))).toBe(false)
  })
})

describe('couponErrorMessage', () => {
  it('maps each coupon failure by code', () => {
    expect(couponErrorMessage(apiError({ code: 'COUPON_INVALID', status: 400 }))).toBe(
      'Cupom inválido. Confira o código e tente de novo.',
    )
    expect(couponErrorMessage(apiError({ code: 'COUPON_EXPIRED', status: 400 }))).toBe(
      'Este cupom expirou.',
    )
  })

  it('shows the minimum subtotal formatted as money', () => {
    const error = apiError({
      code: 'COUPON_MIN_SUBTOTAL',
      status: 400,
      details: { minSubtotal: '1.0' },
    })
    expect(couponErrorMessage(error)).toBe('Este cupom exige um subtotal mínimo de 1.00 ETH.')
    expect(couponErrorMessage(apiError({ code: 'COUPON_MIN_SUBTOTAL', status: 400 }))).toBe(
      'O subtotal do carrinho não atinge o mínimo deste cupom.',
    )
  })

  it('uses a generic message for anything else', () => {
    expect(couponErrorMessage(new Error('x'))).toBe(
      'Não foi possível aplicar o cupom. Tente novamente.',
    )
    const offline = new ApiError({
      kind: 'network',
      code: 'NETWORK_ERROR',
      message: 'Sem conexão.',
    })
    expect(couponErrorMessage(offline)).toBe('Sem conexão.')
  })
})
