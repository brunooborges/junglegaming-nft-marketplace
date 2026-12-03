import * as z from 'zod'
import { describe, expect, it } from 'vitest'
import './zod-config'

describe('zod-config', () => {
  it('turns off the JIT so Zod never probes eval (the CSP has no unsafe-eval)', () => {
    expect(z.config().jitless).toBe(true)
  })

  it('still parses objects with the interpreted path', () => {
    const schema = z.object({ id: z.string(), qty: z.number().int() })

    expect(schema.parse({ id: 'a', qty: 2 })).toEqual({ id: 'a', qty: 2 })
    expect(schema.safeParse({ id: 'a', qty: 1.5 }).success).toBe(false)
  })
})
