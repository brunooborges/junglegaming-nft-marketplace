import { CartSchema, type AddCartItemRequest, type Cart } from '@/contracts'
import { request } from '@/lib/http/client'

/**
 * CART-2 (docs/contracts.md §4.4). O dono (usuário ou visitante) vai nos cabeçalhos do cliente HTTP.
 * A leitura (CART-1) chega com a tela do carrinho (Passo 11).
 */

export function addCartItem(body: AddCartItemRequest): Promise<Cart> {
  return request(CartSchema, { method: 'POST', url: '/cart/items', data: body })
}
