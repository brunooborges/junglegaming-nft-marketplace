import { describe, expect, it } from 'vitest'
import { isAuthPath, isKnownPath, isPrivatePath } from '@/lib/paths'
import { router } from './router'

function sample(path: string): string {
  return path.replace(/\$[^/]*/g, 'x')
}

const routePaths = Object.keys(router.routesByPath).map(sample)

describe('route tree vs known route patterns', () => {
  it('lists the routes that exist', () => {
    expect(routePaths).toEqual(expect.arrayContaining(['/', '/login', '/register', '/checkout']))
  })

  it.each(routePaths.filter((path) => !isAuthPath(path)))('knows the route %s', (path) => {
    expect(isKnownPath(path)).toBe(true)
  })

  it('treats the routes that require auth (staticData) as private', () => {
    const routes = Object.values(router.routesByPath) as unknown as {
      fullPath: string
      options: { staticData?: { requiresAuth?: boolean } }
    }[]
    const privateRoutes = routes
      .filter((route) => route.options.staticData?.requiresAuth === true)
      .map((route) => sample(route.fullPath))

    expect(privateRoutes).toContain('/checkout')
    for (const path of privateRoutes) expect(isPrivatePath(path)).toBe(true)
  })

  it('never lets the auth screens be a redirect target', () => {
    expect(isKnownPath('/login')).toBe(false)
    expect(isKnownPath('/register')).toBe(false)
  })
})
