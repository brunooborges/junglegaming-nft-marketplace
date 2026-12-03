export const WEI_DECIMALS = 18
export const WEI_PER_ETH = 10n ** 18n

const DISPLAY_MIN_DECIMALS = 2
const DISPLAY_MAX_DECIMALS = 6
const DISPLAY_UNIT = 10n ** BigInt(WEI_DECIMALS - DISPLAY_MAX_DECIMALS)

const DECIMAL_PATTERN = /^(0|[1-9]\d*)(?:\.(\d+))?$/
const NEGATIVE_PATTERN = /^-\d+(\.\d+)?$/
const PERCENT_PATTERN = /^\d+(\.\d{1,4})?$/
const PERCENT_SCALE = 10_000n
const MAX_PERCENT = 100n * PERCENT_SCALE

export type MoneyErrorCode =
  'INVALID_FORMAT' | 'NEGATIVE' | 'TOO_MANY_DECIMALS' | 'INVALID_QUANTITY' | 'INVALID_PERCENT'

export class MoneyError extends Error {
  readonly code: MoneyErrorCode
  readonly input: unknown

  constructor(code: MoneyErrorCode, message: string, input: unknown) {
    super(message)
    this.name = 'MoneyError'
    this.code = code
    this.input = input
  }
}

function show(input: unknown): string {
  return typeof input === 'string' ? JSON.stringify(input) : String(input)
}

export function parse(value: string): bigint {
  if (typeof value !== 'string') {
    throw new MoneyError('INVALID_FORMAT', `Valor monetário inválido: ${show(value)}`, value)
  }
  if (NEGATIVE_PATTERN.test(value)) {
    throw new MoneyError('NEGATIVE', `Valor monetário negativo: ${show(value)}`, value)
  }
  const match = DECIMAL_PATTERN.exec(value)
  if (!match) {
    throw new MoneyError('INVALID_FORMAT', `Valor monetário inválido: ${show(value)}`, value)
  }
  const whole = match[1] ?? '0'
  const fraction = match[2] ?? ''
  if (fraction.length > WEI_DECIMALS) {
    throw new MoneyError(
      'TOO_MANY_DECIMALS',
      `Valor monetário com mais de ${String(WEI_DECIMALS)} casas: ${show(value)}`,
      value,
    )
  }
  return BigInt(whole + fraction.padEnd(WEI_DECIMALS, '0'))
}

export function isValidDecimalString(value: unknown): boolean {
  if (typeof value !== 'string') return false
  try {
    parse(value)
    return true
  } catch {
    return false
  }
}

function assertNonNegative(wei: bigint): void {
  if (wei < 0n) throw new MoneyError('NEGATIVE', 'Valor monetário negativo', wei)
}

export function add(a: bigint, b: bigint): bigint {
  assertNonNegative(a)
  assertNonNegative(b)
  return a + b
}

export function sub(a: bigint, b: bigint): bigint {
  assertNonNegative(a)
  assertNonNegative(b)
  const result = a - b
  assertNonNegative(result)
  return result
}

export function mulInt(wei: bigint, quantity: number | bigint): bigint {
  assertNonNegative(wei)
  const isValid =
    typeof quantity === 'bigint' ? quantity >= 0n : Number.isSafeInteger(quantity) && quantity >= 0
  if (!isValid) {
    throw new MoneyError('INVALID_QUANTITY', `Quantidade inválida: ${show(quantity)}`, quantity)
  }
  return wei * BigInt(quantity)
}

export function percentFloor(wei: bigint, percent: number | string): bigint {
  assertNonNegative(wei)
  const text = typeof percent === 'number' ? String(percent) : percent
  if (!PERCENT_PATTERN.test(text)) {
    throw new MoneyError('INVALID_PERCENT', `Percentual inválido: ${show(percent)}`, percent)
  }
  const [whole = '0', fraction = ''] = text.split('.')
  const scaled = BigInt(whole) * PERCENT_SCALE + BigInt(fraction.padEnd(4, '0'))
  if (scaled > MAX_PERCENT) {
    throw new MoneyError('INVALID_PERCENT', `Percentual inválido: ${show(percent)}`, percent)
  }
  return (wei * scaled) / MAX_PERCENT
}

export function compare(a: bigint, b: bigint): -1 | 0 | 1 {
  if (a < b) return -1
  return a > b ? 1 : 0
}

function splitWei(wei: bigint): { whole: bigint; fraction: string } {
  const whole = wei / WEI_PER_ETH
  const fraction = (wei % WEI_PER_ETH).toString().padStart(WEI_DECIMALS, '0')
  return { whole, fraction }
}

export function toDecimalString(wei: bigint): string {
  assertNonNegative(wei)
  const { whole, fraction } = splitWei(wei)
  const trimmed = fraction.replace(/0+$/, '')
  return trimmed === '' ? whole.toString() : `${whole.toString()}.${trimmed}`
}

export function format(wei: bigint): string {
  assertNonNegative(wei)
  let units = wei / DISPLAY_UNIT
  const remainder = wei % DISPLAY_UNIT
  const twice = remainder * 2n
  if (twice > DISPLAY_UNIT || (twice === DISPLAY_UNIT && units % 2n === 1n)) units += 1n

  const scale = 10n ** BigInt(DISPLAY_MAX_DECIMALS)
  const whole = units / scale
  const fraction = (units % scale).toString().padStart(DISPLAY_MAX_DECIMALS, '0')
  const trimmed = fraction.replace(/0+$/, '').padEnd(DISPLAY_MIN_DECIMALS, '0')
  return `${whole.toString()}.${trimmed}`
}
