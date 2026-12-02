import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  MoneyError,
  WEI_PER_ETH,
  add,
  compare,
  format,
  isValidDecimalString,
  mulInt,
  parse,
  percentFloor,
  sub,
  toDecimalString,
} from './money'

function moneyErrorCode(run: () => unknown): string {
  try {
    run()
  } catch (error: unknown) {
    if (error instanceof MoneyError) return error.code
    throw error
  }
  throw new Error('expected a MoneyError')
}

describe('parse', () => {
  it('converts whole and fractional ETH amounts to wei', () => {
    expect(parse('0')).toBe(0n)
    expect(parse('1')).toBe(WEI_PER_ETH)
    expect(parse('0.1')).toBe(100_000_000_000_000_000n)
    expect(parse('12.30')).toBe(12_300_000_000_000_000_000n)
  })

  it('accepts exactly 18 decimal places without losing precision', () => {
    expect(parse('0.000000000000000001')).toBe(1n)
    expect(parse('1.123456789012345678')).toBe(1_123_456_789_012_345_678n)
    expect(parse('123456789.999999999999999999')).toBe(123_456_789_999_999_999_999_999_999n)
  })

  it.each(['', ' ', '.5', '5.', '1.', 'abc', '1e3', '0x10', '1,5', ' 1', '1 ', '00.5', '01', '+1'])(
    'rejects malformed input %j with INVALID_FORMAT',
    (input) => {
      expect(moneyErrorCode(() => parse(input))).toBe('INVALID_FORMAT')
    },
  )

  it.each(['-1', '-0.5', '-0'])('rejects negative input %j with NEGATIVE', (input) => {
    expect(moneyErrorCode(() => parse(input))).toBe('NEGATIVE')
  })

  it('rejects more than 18 decimal places with TOO_MANY_DECIMALS', () => {
    expect(moneyErrorCode(() => parse('0.0000000000000000001'))).toBe('TOO_MANY_DECIMALS')
  })

  it('rejects non-string input at runtime', () => {
    expect(moneyErrorCode(() => parse(0.1 as unknown as string))).toBe('INVALID_FORMAT')
    expect(moneyErrorCode(() => parse(null as unknown as string))).toBe('INVALID_FORMAT')
    expect(moneyErrorCode(() => parse(undefined as unknown as string))).toBe('INVALID_FORMAT')
  })

  it('carries the offending input on the error', () => {
    let caught: unknown
    try {
      parse('nope')
    } catch (error: unknown) {
      caught = error
    }

    expect(caught).toBeInstanceOf(MoneyError)
    expect((caught as MoneyError).input).toBe('nope')
    expect((caught as MoneyError).message).toContain('nope')
  })
})

describe('isValidDecimalString', () => {
  it('is a plain boolean, not a lossy type guard', () => {
    expectTypeOf(isValidDecimalString).returns.toEqualTypeOf<boolean>()
    const value = 'abc'
    if (!isValidDecimalString(value)) expectTypeOf(value).toEqualTypeOf<string>()
  })

  it('mirrors parse without throwing', () => {
    expect(isValidDecimalString('0.02')).toBe(true)
    expect(isValidDecimalString('1.0000000000000000001')).toBe(false)
    expect(isValidDecimalString('-1')).toBe(false)
    expect(isValidDecimalString(3)).toBe(false)
  })
})

describe('add / sub', () => {
  it('adds 0.1 and 0.2 to exactly 0.3', () => {
    const total = add(parse('0.1'), parse('0.2'))

    expect(total).toBe(parse('0.3'))
    expect(toDecimalString(total)).toBe('0.3')
    expect(format(total)).toBe('0.30')
  })

  it('adds 18-decimal values exactly', () => {
    const total = add(parse('0.000000000000000001'), parse('0.999999999999999999'))

    expect(total).toBe(WEI_PER_ETH)
  })

  it('subtracts and never returns a negative amount', () => {
    expect(sub(parse('1'), parse('0.25'))).toBe(parse('0.75'))
    expect(sub(parse('1'), parse('1'))).toBe(0n)
    expect(moneyErrorCode(() => sub(parse('0.1'), parse('0.2')))).toBe('NEGATIVE')
  })

  it('rejects negative operands', () => {
    expect(moneyErrorCode(() => add(-1n, 1n))).toBe('NEGATIVE')
    expect(moneyErrorCode(() => sub(1n, -1n))).toBe('NEGATIVE')
  })
})

describe('mulInt', () => {
  it('multiplies by an integer quantity', () => {
    expect(mulInt(parse('0.0042'), 3)).toBe(parse('0.0126'))
    expect(mulInt(parse('0.1'), 3n)).toBe(parse('0.3'))
    expect(mulInt(parse('5'), 0)).toBe(0n)
  })

  it.each([1.5, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid quantity %s',
    (quantity) => {
      expect(moneyErrorCode(() => mulInt(1n, quantity))).toBe('INVALID_QUANTITY')
    },
  )

  it('rejects a negative bigint quantity or amount', () => {
    expect(moneyErrorCode(() => mulInt(1n, -1n))).toBe('INVALID_QUANTITY')
    expect(moneyErrorCode(() => mulInt(-1n, 2))).toBe('NEGATIVE')
  })
})

describe('percentFloor', () => {
  it('computes whole percentages', () => {
    expect(percentFloor(parse('2'), 10)).toBe(parse('0.2'))
    expect(percentFloor(parse('1'), 15)).toBe(parse('0.15'))
    expect(percentFloor(parse('1'), 100)).toBe(parse('1'))
    expect(percentFloor(parse('1'), 0)).toBe(0n)
  })

  it('floors to the wei instead of rounding', () => {
    // 1 wei * 10% = 0.1 wei -> 0
    expect(percentFloor(1n, 10)).toBe(0n)
    // 19 wei * 10% = 1.9 wei -> 1
    expect(percentFloor(19n, 10)).toBe(1n)
    // 0.333333333333333333 ETH * 10% = 0.0333333333333333333 -> floored at the 18th decimal
    expect(percentFloor(parse('0.333333333333333333'), 10)).toBe(parse('0.033333333333333333'))
  })

  it('accepts fractional percentages as strings up to 4 decimals', () => {
    expect(percentFloor(parse('1'), '12.5')).toBe(parse('0.125'))
    expect(percentFloor(parse('1'), '0.0001')).toBe(parse('0.000001'))
  })

  it.each([-1, 101, 'abc', '1.00001', Number.NaN, '', '1e1'])(
    'rejects invalid percent %j',
    (percent) => {
      expect(moneyErrorCode(() => percentFloor(1n, percent))).toBe('INVALID_PERCENT')
    },
  )

  it('rejects a negative amount', () => {
    expect(moneyErrorCode(() => percentFloor(-1n, 10))).toBe('NEGATIVE')
  })
})

describe('compare', () => {
  it('returns -1, 0 and 1', () => {
    expect(compare(parse('0.1'), parse('0.2'))).toBe(-1)
    expect(compare(parse('0.3'), add(parse('0.1'), parse('0.2')))).toBe(0)
    expect(compare(parse('12.3'), parse('2.3'))).toBe(1)
  })
})

describe('format', () => {
  it('shows at least 2 decimals', () => {
    expect(format(0n)).toBe('0.00')
    expect(format(parse('1'))).toBe('1.00')
    expect(format(parse('4.2'))).toBe('4.20')
    expect(format(parse('0.3'))).toBe('0.30')
    expect(format(parse('12.30'))).toBe('12.30')
  })

  it('keeps up to 6 decimals and trims trailing zeros', () => {
    expect(format(parse('0.0042'))).toBe('0.0042')
    expect(format(parse('0.123456'))).toBe('0.123456')
    expect(format(parse('0.12300'))).toBe('0.123')
    expect(format(parse('1.250000'))).toBe('1.25')
  })

  it('rounds half to even at the 6th decimal', () => {
    // exact ties
    expect(format(parse('0.1234565'))).toBe('0.123456') // 6 is even -> stays
    expect(format(parse('0.1234575'))).toBe('0.123458') // 7 is odd -> up
    expect(format(parse('0.0000005'))).toBe('0.00') // 0 is even -> stays
    expect(format(parse('0.0000015'))).toBe('0.000002') // 1 is odd -> up
    // not ties
    expect(format(parse('0.1234564999'))).toBe('0.123456')
    expect(format(parse('0.1234565001'))).toBe('0.123457')
  })

  it('carries rounding into the integer part', () => {
    expect(format(parse('0.9999995'))).toBe('1.00') // 999999|5 -> 9 is odd -> up -> 1.000000
    expect(format(parse('9.9999996'))).toBe('10.00')
  })

  it('formats 18-decimal and large values without Number conversion', () => {
    expect(format(1n)).toBe('0.00')
    expect(format(parse('123456789012345678.123456789012345678'))).toBe('123456789012345678.123457')
  })

  it('displayed values add up exactly for amounts that fit in 6 decimals', () => {
    const subtotal = add(parse('4.2'), parse('0.45'))
    const discount = percentFloor(subtotal, 10)
    const total = add(sub(subtotal, discount), parse('0.0042'))

    expect(format(subtotal)).toBe('4.65')
    expect(format(discount)).toBe('0.465')
    expect(format(total)).toBe('4.1892')
  })

  it('rejects negative amounts', () => {
    expect(moneyErrorCode(() => format(-1n))).toBe('NEGATIVE')
  })
})

describe('toDecimalString', () => {
  it('serializes exactly, trimming trailing zeros', () => {
    expect(toDecimalString(0n)).toBe('0')
    expect(toDecimalString(parse('1'))).toBe('1')
    expect(toDecimalString(parse('1.50'))).toBe('1.5')
    expect(toDecimalString(1n)).toBe('0.000000000000000001')
    expect(toDecimalString(parse('12.30'))).toBe('12.3')
  })

  it('round-trips with parse for any valid DecimalString', () => {
    for (const value of ['0', '0.02', '12.3', '0.000000000000000001', '999.999999999999999999']) {
      expect(toDecimalString(parse(value))).toBe(value)
    }
  })

  it('rejects negative amounts', () => {
    expect(moneyErrorCode(() => toDecimalString(-1n))).toBe('NEGATIVE')
  })
})
