import type { Network, WalletFields, WalletSelection, WalletType } from '@/contracts'
import type { MockDbState } from '@/mocks/db/types'
import { fieldError } from '@/mocks/util/field-errors'
import { httpError } from '@/mocks/util/http-error'
import { effectiveFields } from './wallets'
import { getOwn } from '@/mocks/util/own'

export interface ResolvedWallet {
  walletId: string | null

  walletKey: string
  network: Network
  address: string

  snapshot: { id: string; role: 'primary' | 'secondary'; nickname: string; walletType: WalletType }
  fields: WalletFields
}

export function oneOffWalletKey(network: Network, address: string): string {
  return `oneoff:${network}:${address}`
}

export function resolveWalletSelection(
  state: MockDbState,
  userId: string,
  selection: WalletSelection,
): ResolvedWallet {
  if (selection.kind === 'saved') {
    const record = getOwn(state.wallets, selection.walletId)
    if (!record) throw httpError.notFound('WALLET_NOT_FOUND')
    if (record.userId !== userId) throw httpError.forbidden('WALLET_FORBIDDEN')
    const fields = effectiveFields(state, record)
    return {
      walletId: record.id,
      walletKey: record.id,
      network: fields.network,
      address: fields.address,
      snapshot: {
        id: record.id,
        role: record.role,
        nickname: fields.nickname,
        walletType: fields.walletType,
      },
      fields,
    }
  }
  const fields: WalletFields = {
    ...selection.wallet,
    secondaryEnsOrAddress: selection.wallet.secondaryEnsOrAddress ?? null,
  }
  if (!state.referralCodes.includes(fields.referralCode)) {
    throw httpError.badRequest('VALIDATION_ERROR', {
      fieldErrors: { 'wallet.wallet.referralCode': [fieldError('REFERRAL_CODE_INVALID')] },
    })
  }
  const key = oneOffWalletKey(fields.network, fields.address)
  return {
    walletId: null,
    walletKey: key,
    network: fields.network,
    address: fields.address,
    snapshot: {
      id: key,
      role: 'primary',
      nickname: fields.nickname,
      walletType: fields.walletType,
    },
    fields,
  }
}
