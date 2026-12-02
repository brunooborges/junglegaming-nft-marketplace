import { describe, expect, it } from 'vitest'
import * as z from 'zod'
import {
  CouponCodeSchema,
  DecimalStringSchema,
  DisplayNameSchema,
  EmailSchema,
  EnsNameSchema,
  ImageRefSchema,
  IsoDateTimeSchema,
  NetworkSchema,
  NicknameSchema,
  NoteSchema,
  PasswordSchema,
  QuantitySchema,
  ReferralCodeSchema,
  UsernameSchema,
  pageSchema,
} from './common'

function accepts(schema: z.ZodType, value: unknown): boolean {
  return schema.safeParse(value).success
}

describe('DecimalStringSchema (docs/contracts.md §1)', () => {
  it.each(['0', '1', '0.02', '12.30', '0.000000000000000001', '999.999999999999999999', '10'])(
    'accepts %j',
    (value) => {
      expect(accepts(DecimalStringSchema, value)).toBe(true)
    },
  )

  it.each([
    '',
    '-1',
    '+1',
    '.5',
    '5.',
    '01',
    '00.5',
    '1e3',
    '1,5',
    ' 1',
    '0.0000000000000000001',
    'NaN',
    'Infinity',
  ])('rejects %j', (value) => {
    expect(accepts(DecimalStringSchema, value)).toBe(false)
  })

  it('rejects numbers: money is never a number on the wire', () => {
    expect(accepts(DecimalStringSchema, 0.1)).toBe(false)
    expect(accepts(DecimalStringSchema, 1)).toBe(false)
  })
})

describe('IsoDateTimeSchema', () => {
  it('accepts UTC timestamps with milliseconds and Z', () => {
    expect(accepts(IsoDateTimeSchema, '2026-06-01T12:00:00.000Z')).toBe(true)
  })

  it.each(['2026-06-01', '2026-06-01T12:00:00Z', '2026-06-01T12:00:00.000+02:00', 'yesterday', 0])(
    'rejects %j',
    (value) => {
      expect(accepts(IsoDateTimeSchema, value)).toBe(false)
    },
  )
})

describe('shared primitives', () => {
  it('accepts only the three networks', () => {
    expect(accepts(NetworkSchema, 'ethereum')).toBe(true)
    expect(accepts(NetworkSchema, 'bitcoin')).toBe(false)
  })

  it('accepts quantities 1..99 as integers', () => {
    expect([1, 99].every((n) => accepts(QuantitySchema, n))).toBe(true)
    expect([0, 100, 1.5, -1, '2'].some((n) => accepts(QuantitySchema, n))).toBe(false)
  })

  it('validates image references', () => {
    const image = { src: '/images/nfts/nft_001.webp', alt: 'Macaco', width: 640, height: 640 }

    expect(accepts(ImageRefSchema, image)).toBe(true)
    expect(accepts(ImageRefSchema, { ...image, width: 0 })).toBe(false)
    expect(accepts(ImageRefSchema, { ...image, src: '' })).toBe(false)
    expect(accepts(ImageRefSchema, { src: image.src })).toBe(false)
  })
})

describe('pageSchema', () => {
  const Numbers = pageSchema(z.number())

  it('wraps items with pagination metadata', () => {
    const page = { items: [1, 2], page: 1, pageSize: 12, total: 2, totalPages: 1 }

    expect(Numbers.parse(page)).toEqual(page)
  })

  it('allows a page beyond totalPages with no items (contract: 200 with items: [])', () => {
    expect(accepts(Numbers, { items: [], page: 9, pageSize: 12, total: 3, totalPages: 1 })).toBe(
      true,
    )
  })

  it.each([
    { items: ['a'], page: 1, pageSize: 12, total: 1, totalPages: 1 },
    { items: [1], page: 0, pageSize: 12, total: 1, totalPages: 1 },
    { items: [1], page: 1, pageSize: 12, total: -1, totalPages: 1 },
    { items: [1], page: 1, pageSize: 12, total: 1 },
  ])('rejects %j', (value) => {
    expect(accepts(Numbers, value)).toBe(false)
  })
})

describe('form field rules (docs/contracts.md §3 table)', () => {
  it('displayName: 2-50 chars after trim', () => {
    expect(accepts(DisplayNameSchema, 'Ana')).toBe(true)
    expect(accepts(DisplayNameSchema, ' A ')).toBe(false)
    expect(accepts(DisplayNameSchema, 'x'.repeat(51))).toBe(false)
    expect(DisplayNameSchema.parse('  Ana  ')).toBe('Ana')
  })

  it('username: ^[a-z0-9_.]{3,30}$', () => {
    expect(accepts(UsernameSchema, 'ana.ribeiro_1')).toBe(true)
    expect(
      ['ab', 'Ana', 'ana-r', 'a'.repeat(31), 'ana ribeiro'].some((v) => accepts(UsernameSchema, v)),
    ).toBe(false)
  })

  it('email: valid, <= 254, lowercased', () => {
    expect(EmailSchema.parse('Ana@Kurio.test')).toBe('ana@kurio.test')
    expect(accepts(EmailSchema, 'not-an-email')).toBe(false)
    expect(accepts(EmailSchema, `${'a'.repeat(250)}@x.io`)).toBe(false)
  })

  it('password: 8-72 with a letter and a digit', () => {
    expect(accepts(PasswordSchema, 'Ana@Kurio2026')).toBe(true)
    expect(
      ['short1', 'onlyletters', '12345678', 'a1'.repeat(37)].some((v) =>
        accepts(PasswordSchema, v),
      ),
    ).toBe(false)
  })

  it('ensName: lowercase label ending in .eth', () => {
    expect(accepts(EnsNameSchema, 'ana.eth')).toBe(true)
    expect(accepts(EnsNameSchema, 'ana-ribeiro.eth')).toBe(true)
    expect(
      ['ana', 'Ana.eth', '-ana.eth', 'ana-.eth', 'ana.com'].some((v) => accepts(EnsNameSchema, v)),
    ).toBe(false)
  })

  it('referralCode: ^[A-Z0-9-]{4,20}$', () => {
    expect(accepts(ReferralCodeSchema, 'KURIO-2026')).toBe(true)
    expect(
      ['abc', 'kurio-2026', 'A'.repeat(21), 'KURIO 2026'].some((v) =>
        accepts(ReferralCodeSchema, v),
      ),
    ).toBe(false)
  })

  it('nickname: 2-30', () => {
    expect(accepts(NicknameSchema, 'Principal')).toBe(true)
    expect(accepts(NicknameSchema, 'x')).toBe(false)
    expect(accepts(NicknameSchema, 'x'.repeat(31))).toBe(false)
  })

  it('note: optional, <= 500', () => {
    expect(accepts(NoteSchema, 'x'.repeat(500))).toBe(true)
    expect(accepts(NoteSchema, 'x'.repeat(501))).toBe(false)
  })

  it('coupon code: trimmed, upper-cased, 3-20', () => {
    expect(CouponCodeSchema.parse('  kurio10 ')).toBe('KURIO10')
    expect(accepts(CouponCodeSchema, 'ab')).toBe(false)
    expect(accepts(CouponCodeSchema, 'A'.repeat(21))).toBe(false)
  })
})
