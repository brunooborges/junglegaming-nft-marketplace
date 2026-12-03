import {
  CartSchema,
  QuoteSchema,
  type AddCartItemRequest,
  type Cart,
  type Quote,
  type QuoteRequest,
} from '@/contracts'
import { request } from '@/lib/http/client'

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

export function fetchQuote(body: QuoteRequest, signal?: AbortSignal): Promise<Quote> {
  return request(QuoteSchema, { method: 'POST', url: '/quotes', data: body, signal })
}
