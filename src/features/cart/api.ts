import {
  CartSchema,
  QuoteSchema,
  type AddCartItemRequest,
  type Cart,
  type Quote,
  type QuoteRequest,
} from '@/contracts'
import { request } from '@/lib/http/client'

/**
 * CART-1..CART-6 e QUOTE-1 (docs/contracts.md §4.4 e §4.5). O dono (usuário ou visitante) vai nos
 * cabeçalhos do cliente HTTP; o merge de visitante (CART-7) mora em `features/auth` (evita o ciclo cart ↔ auth).
 */

export function fetchCart(signal?: AbortSignal): Promise<Cart> {
  return request(CartSchema, { url: '/cart', signal })
}

export function addCartItem(body: AddCartItemRequest): Promise<Cart> {
  return request(CartSchema, { method: 'POST', url: '/cart/items', data: body })
}

export function updateCartItem(itemId: string, quantity: number): Promise<Cart> {
  return request(CartSchema, {
    method: 'PATCH',
    url: `/cart/items/${encodeURIComponent(itemId)}`,
    data: { quantity },
  })
}

export function removeCartItem(itemId: string): Promise<Cart> {
  return request(CartSchema, { method: 'DELETE', url: `/cart/items/${encodeURIComponent(itemId)}` })
}

export function applyCoupon(code: string): Promise<Cart> {
  return request(CartSchema, { method: 'PUT', url: '/cart/coupon', data: { code } })
}

export function removeCoupon(): Promise<Cart> {
  return request(CartSchema, { method: 'DELETE', url: '/cart/coupon' })
}

/** POST usado como leitura (ARCHITECTURE.md §6): o servidor persiste a cotação por 1 h. */
export function fetchQuote(body: QuoteRequest, signal?: AbortSignal): Promise<Quote> {
  return request(QuoteSchema, { method: 'POST', url: '/quotes', data: body, signal })
}
