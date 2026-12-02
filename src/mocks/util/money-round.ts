import { WEI_DECIMALS, toDecimalString } from '@/lib/money'

/** Trunca `wei` para `decimals` casas decimais (floor). */
export function floorToDecimals(wei: bigint, decimals: number): bigint {
  const unit = 10n ** BigInt(WEI_DECIMALS - decimals)
  return wei - (wei % unit)
}

/** `DecimalString` com ao menos 2 casas (`'12.30'`, `'0.10'`), como os preços aparecem no contrato. */
export function toPriceString(wei: bigint): string {
  const text = toDecimalString(wei)
  const [whole = '0', fraction = ''] = text.split('.')
  return `${whole}.${fraction.padEnd(2, '0')}`
}
