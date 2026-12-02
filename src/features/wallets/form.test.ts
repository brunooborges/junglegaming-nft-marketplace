import { describe, expect, it } from 'vitest'
import type { Wallet } from '@/contracts'
import { ApiError, type ApiErrorInit } from '@/lib/http/api-error'
import {
  changedWalletFields,
  emptyWalletValues,
  errorsFromWalletApi,
  validateWallet,
  walletToValues,
  type WalletFormValues,
} from './form'

const WALLET: Wallet = {
  id: 'wal_a_primary',
  role: 'primary',
  sameAsPrimary: false,
  displayName: 'Ana Ribeiro',
  nickname: 'Carteira principal',
  network: 'ethereum',
  profileName: 'Ana R.',
  address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
  secondaryEnsOrAddress: null,
  walletType: 'metamask',
  referralCode: 'KURIO-2026',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  createdAt: '2026-06-01T12:00:00.000Z',
  updatedAt: '2026-06-01T12:00:00.000Z',
}

function values(patch: Partial<WalletFormValues> = {}): WalletFormValues {
  return { ...walletToValues(WALLET), ...patch }
}

function validOf(input: WalletFormValues) {
  const result = validateWallet(input)
  if (!result.ok) throw new Error(`valores inválidos no teste: ${JSON.stringify(result.errors)}`)
  return result.data
}

function apiError(init: Partial<ApiErrorInit>): ApiError {
  return new ApiError({
    kind: 'http',
    code: 'VALIDATION_ERROR',
    message: 'x',
    status: 400,
    ...init,
  })
}

describe('walletToValues / emptyWalletValues', () => {
  it('shows the ENS label without .eth and an absent secondary as an empty string', () => {
    expect(walletToValues(WALLET)).toMatchObject({
      ensName: 'ana',
      secondaryEnsOrAddress: '',
      network: 'ethereum',
      walletType: 'metamask',
    })
  })

  it('starts empty, optionally pre-filled with the collector data', () => {
    expect(emptyWalletValues()).toMatchObject({ network: '', walletType: '', address: '' })
    expect(emptyWalletValues({ email: 'ana@kurio.test' }).email).toBe('ana@kurio.test')
  })
})

describe('validateWallet', () => {
  it('normalizes and accepts a valid wallet (empty secondary becomes null)', () => {
    expect(
      validOf(values({ referralCode: ' kurio-2026 ', email: 'ANA@kurio.test ', ensName: 'ANA' })),
    ).toEqual({
      displayName: 'Ana Ribeiro',
      nickname: 'Carteira principal',
      network: 'ethereum',
      profileName: 'Ana R.',
      address: '0x088d0c15c2f328c1ca2d56569f04b18bc3856df3',
      secondaryEnsOrAddress: null,
      walletType: 'metamask',
      referralCode: 'KURIO-2026',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
    })
  })

  it('reports empty required fields in the order of the form', () => {
    const result = validateWallet(emptyWalletValues())
    expect(result).toMatchObject({
      ok: false,
      first: 'displayName',
      errors: {
        displayName: 'Informe o nome de exibição.',
        nickname: 'Informe o apelido da carteira.',
        network: 'Selecione uma rede.',
        profileName: 'Informe o nome do perfil.',
        address: 'Informe o endereço da carteira.',
        walletType: 'Selecione o tipo de carteira.',
        referralCode: 'Informe o código de indicação.',
        email: 'Informe o e-mail.',
        ensName: 'Informe o nome ENS.',
      },
    })
    expect(result).toMatchObject({ ok: false })
    if (!result.ok) expect(result.errors.secondaryEnsOrAddress).toBeUndefined()
  })

  it('checks the address against the selected network', () => {
    expect(validateWallet(values({ address: '0x123' }))).toMatchObject({
      ok: false,
      first: 'address',
      errors: { address: 'Endereço inválido para a rede selecionada.' },
    })
    expect(validateWallet(values({ network: 'solana' }))).toMatchObject({
      ok: false,
      first: 'address',
    })
    expect(
      validateWallet(
        values({ network: 'solana', address: 'YBwT3RqXDue2vCE4czVvPUzeE8JJuSXGYBwT3RqXDue2' }),
      ),
    ).toMatchObject({ ok: true })
  })

  it('accepts an ENS name or a valid address as secondary, and rejects anything else', () => {
    expect(validateWallet(values({ secondaryEnsOrAddress: 'ana-2.eth' }))).toMatchObject({
      ok: true,
    })
    expect(
      validateWallet(
        values({ secondaryEnsOrAddress: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2' }),
      ),
    ).toMatchObject({ ok: true })
    expect(validateWallet(values({ secondaryEnsOrAddress: 'qualquer coisa' }))).toMatchObject({
      ok: false,
      errors: { secondaryEnsOrAddress: 'Informe um ENS (.eth) ou endereço válido.' },
    })
  })

  it.each([
    ['displayName', 'A', 'Use de 2 a 50 caracteres.'],
    ['nickname', 'x', 'Use de 2 a 30 caracteres.'],
    ['profileName', 'x', 'Use de 2 a 50 caracteres.'],
    ['email', 'sem-arroba', 'Informe um e-mail válido.'],
    ['ensName', 'a b', 'Use um nome ENS válido, como nome.eth.'],
    ['referralCode', 'ab', 'Use de 4 a 20 caracteres: letras maiúsculas, números ou "-".'],
  ] as const)('rejects an invalid %s', (field, value, message) => {
    expect(validateWallet(values({ [field]: value }))).toMatchObject({
      ok: false,
      first: field,
      errors: { [field]: message },
    })
  })
})

describe('changedWalletFields', () => {
  it('returns only the fields that differ from the saved wallet', () => {
    const next = validOf(values({ nickname: 'Cofre', walletType: 'coinbase' }))
    expect(changedWalletFields(WALLET, next)).toEqual({ nickname: 'Cofre', walletType: 'coinbase' })
  })

  it('treats an absent secondary and null as the same value', () => {
    expect(changedWalletFields(WALLET, validOf(values()))).toEqual({})
  })
})

describe('errorsFromWalletApi', () => {
  it('maps field errors by code and field', () => {
    const error = apiError({
      fieldErrors: {
        address: [{ code: 'ADDRESS_INVALID', message: 'x' }],
        secondaryEnsOrAddress: [{ code: 'ADDRESS_INVALID', message: 'x' }],
        referralCode: [{ code: 'REFERRAL_CODE_INVALID', message: 'x' }],
        ensName: [{ code: 'ENS_INVALID', message: 'x' }],
        email: [{ code: 'REQUIRED', message: 'x' }],
      },
    })
    expect(errorsFromWalletApi(error)).toEqual({
      fields: {
        address: 'Endereço inválido para a rede selecionada.',
        secondaryEnsOrAddress: 'Informe um ENS (.eth) ou endereço válido.',
        referralCode: 'Código de indicação não reconhecido.',
        ensName: 'Use um nome ENS válido, como nome.eth.',
        email: 'Informe o e-mail.',
      },
    })
  })

  it('explains a duplicated address on the address field', () => {
    const error = apiError({
      status: 409,
      code: 'WALLET_ADDRESS_DUPLICATE',
      fieldErrors: { address: [{ code: 'ADDRESS_INVALID', message: 'x' }] },
    })
    expect(errorsFromWalletApi(error).fields.address).toBe(
      'Este endereço já está cadastrado em outra carteira.',
    )
  })

  it('turns the role conflicts into a form message', () => {
    expect(errorsFromWalletApi(apiError({ status: 409, code: 'WALLET_ROLE_TAKEN' })).form).toBe(
      'Você já tem uma carteira neste papel. Atualize a página para editá-la.',
    )
    expect(
      errorsFromWalletApi(apiError({ status: 409, code: 'PRIMARY_WALLET_REQUIRED' })).form,
    ).toBe('Cadastre a carteira principal antes da secundária.')
  })

  it('turns connectivity, server and unknown failures into a form message', () => {
    expect(errorsFromWalletApi(apiError({ kind: 'timeout', code: 'TIMEOUT' })).form).toBe(
      'Não foi possível conectar. Verifique sua conexão e tente novamente.',
    )
    expect(errorsFromWalletApi(apiError({ status: 500, code: 'INTERNAL_ERROR' })).form).toBe(
      'Serviço indisponível no momento. Tente novamente em instantes.',
    )
    expect(errorsFromWalletApi(new Error('boom')).form).toBe(
      'Não foi possível concluir. Tente novamente.',
    )
  })
})
