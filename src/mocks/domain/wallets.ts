import {
  ENS_NAME_PATTERN,
  isValidWalletAddress,
  type Wallet,
  type WalletFields,
  type WalletList,
} from '@/contracts'
import type { MockDbState, WalletRecord } from '@/mocks/db/types'

/** Leitura e regras de carteira (contracts §4.9): principal primeiro, espelhamento na leitura. */

export function userWallets(state: MockDbState, userId: string): WalletRecord[] {
  return Object.values(state.wallets)
    .filter((wallet) => wallet.userId === userId)
    .sort((a, b) => (a.role === b.role ? 0 : a.role === 'primary' ? -1 : 1))
}

export function walletFields(record: WalletFields): WalletFields {
  return {
    displayName: record.displayName,
    nickname: record.nickname,
    network: record.network,
    profileName: record.profileName,
    address: record.address,
    secondaryEnsOrAddress: record.secondaryEnsOrAddress,
    walletType: record.walletType,
    referralCode: record.referralCode,
    email: record.email,
    ensName: record.ensName,
  }
}

/** Secundária espelhada: os campos vêm da principal; `id`, papel e datas são da própria. */
export function walletView(record: WalletRecord, primary: WalletRecord | undefined): Wallet {
  const source = record.sameAsPrimary && primary ? primary : record
  return {
    ...walletFields(source),
    id: record.id,
    role: record.role,
    sameAsPrimary: record.sameAsPrimary,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

export function walletListView(state: MockDbState, userId: string): WalletList {
  const wallets = userWallets(state, userId)
  const primary = wallets.find((wallet) => wallet.role === 'primary')
  return { items: wallets.map((wallet) => walletView(wallet, primary)) }
}

/** Campos efetivos de uma carteira salva (com espelhamento aplicado). */
export function effectiveFields(state: MockDbState, record: WalletRecord): WalletFields {
  const primary = userWallets(state, record.userId).find((wallet) => wallet.role === 'primary')
  return walletFields(record.sameAsPrimary && primary ? primary : record)
}

/** `ADDRESS_INVALID` por campo, validando contra a rede (armazenada ou nova). */
export function addressProblems(fields: {
  network: WalletFields['network']
  address: string
  secondaryEnsOrAddress?: string | null | undefined
}): ('address' | 'secondaryEnsOrAddress')[] {
  const problems: ('address' | 'secondaryEnsOrAddress')[] = []
  if (!isValidWalletAddress(fields.network, fields.address)) problems.push('address')
  const secondary = fields.secondaryEnsOrAddress
  if (
    secondary !== null &&
    secondary !== undefined &&
    !ENS_NAME_PATTERN.test(secondary) &&
    !isValidWalletAddress(fields.network, secondary)
  ) {
    problems.push('secondaryEnsOrAddress')
  }
  return problems
}

export function sameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}
