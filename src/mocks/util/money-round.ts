import { WEI_DECIMALS, toDecimalString } from '@/lib/money'

export function floorToDecimals(wei: bigint, decimals: number): bigint {
  const unit = 10n ** BigInt(WEI_DECIMALS - decimals)
  return wei - (wei % unit)
}

export function toPriceString(wei: bigint): string {
  const text = toDecimalString(wei)
  const [whole = '0', fraction = ''] = text.split('.')
  return `${whole}.${fraction.padEnd(2, '0')}`
}
