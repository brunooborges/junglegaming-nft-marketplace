/**
 * Paths of routes that later steps create (login/register Step 7, cart Step 11, profile Step 12).
 * They are not in the generated route tree yet, so TanStack's typed `to` would reject the
 * literals. Typing them as `string` keeps navigation client-side meanwhile; once each route file
 * exists, narrow these to literals so the compiler checks them again.
 */
export const PATHS: { readonly cart: string; readonly login: string; readonly profile: string } = {
  cart: '/cart',
  login: '/login',
  profile: '/account/profile',
}
