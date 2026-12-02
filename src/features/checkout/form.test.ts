import { describe, expect, it } from 'vitest'
import type { Profile, Wallet } from '@/contracts'
import {
  FORM_FIELD_ORDER,
  emptyForm,
  mapServerFieldErrors,
  prefillForm,
  validateCheckoutForm,
  walletFieldsOf,
  type CheckoutFormValues,
} from './form'

const wallet: Wallet = {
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

const profile: Profile = {
  userId: 'usr_a',
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  walletNickname: 'Carteira principal',
  avatarUrl: null,
  updatedAt: '2026-06-01T12:00:00.000Z',
}

const valid: CheckoutFormValues = {
  ...emptyForm(),
  displayName: 'Ana Ribeiro',
  username: 'anaribeiro',
  profileName: 'Ana R.',
  email: 'ana@kurio.test',
  ensName: 'ana.eth',
  referralCode: 'kurio-2026 ',
  note: '',
  network: 'polygon',
  address: '0xc7b421082a60bbf441f9229e305ce5814c05e5e2',
  walletType: 'walletconnect',
}

describe('prefillForm (D4)', () => {
  it('prefills collector data from the profile and the wallet fields from the saved wallet', () => {
    expect(prefillForm(profile, wallet)).toEqual({
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      profileName: 'Ana R.',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
      referralCode: 'KURIO-2026',
      note: '',
      network: 'ethereum',
      address: wallet.address,
      secondaryEnsOrAddress: '',
      walletType: 'metamask',
    })
  })

  it('leaves the wallet fields empty when the user has no saved wallet', () => {
    expect(prefillForm(profile, null)).toMatchObject({
      displayName: 'Ana Ribeiro',
      network: '',
      address: '',
      walletType: '',
    })
  })

  it('is empty without a profile either', () => {
    expect(prefillForm(undefined, null)).toEqual(emptyForm())
  })
})

describe('walletFieldsOf', () => {
  it('takes the locked fields from a saved wallet', () => {
    expect(walletFieldsOf(wallet)).toEqual({
      network: 'ethereum',
      address: wallet.address,
      secondaryEnsOrAddress: '',
      walletType: 'metamask',
    })
  })
})

describe('validateCheckoutForm', () => {
  it('builds the collector (normalizing the referral code) and, for a one-off wallet, its fields', () => {
    const result = validateCheckoutForm(valid, { kind: 'oneOff' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.collector).toEqual({
      displayName: 'Ana Ribeiro',
      username: 'anaribeiro',
      profileName: 'Ana R.',
      email: 'ana@kurio.test',
      ensName: 'ana.eth',
      referralCode: 'KURIO-2026',
    })
    expect(result.oneOff).toMatchObject({
      network: 'polygon',
      address: valid.address,
      walletType: 'walletconnect',
      secondaryEnsOrAddress: null,
    })
  })

  it('does not require wallet fields for a saved wallet (they are locked) and keeps the note when set', () => {
    const result = validateCheckoutForm(
      { ...valid, network: '', address: '', walletType: '', note: ' olá ' },
      { kind: 'saved' },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.collector.note).toBe('olá')
    expect(result.oneOff).toBeUndefined()
  })

  it('reports every invalid field with a pt-BR message and the first in DOM order', () => {
    const result = validateCheckoutForm(emptyForm(), { kind: 'oneOff' })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.displayName).toBe('Informe o nome de exibição.')
    expect(result.errors.network).toBe('Selecione uma rede.')
    expect(result.errors.walletType).toBe('Selecione o tipo de carteira.')
    expect(result.errors.address).toBe('Informe o endereço da carteira.')
    expect(result.errors.ensName).toBe('Informe o nome ENS.')
    expect(result.first).toBe('displayName')
  })

  it('validates formats: username, e-mail, ENS, referral code and address per network', () => {
    const result = validateCheckoutForm(
      {
        ...valid,
        username: 'Ana Ribeiro',
        email: 'ana',
        ensName: 'ana',
        referralCode: '??',
        address: '0x123',
      },
      { kind: 'oneOff' },
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toMatchObject({
      username: 'Use de 3 a 30 caracteres: letras minúsculas, números, "_" ou ".".',
      email: 'Informe um e-mail válido.',
      ensName: 'Use um nome ENS válido, como nome.eth.',
      referralCode: 'Use de 4 a 20 caracteres: letras maiúsculas, números ou "-".',
      address: 'Endereço inválido para a rede selecionada.',
    })
  })

  it('accepts an optional secondary ENS or address and rejects a bad one', () => {
    const ok = validateCheckoutForm(
      { ...valid, secondaryEnsOrAddress: 'bia.eth' },
      { kind: 'oneOff' },
    )
    expect(ok.ok && ok.oneOff?.secondaryEnsOrAddress).toBe('bia.eth')
    const bad = validateCheckoutForm({ ...valid, secondaryEnsOrAddress: 'xyz' }, { kind: 'oneOff' })
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.errors.secondaryEnsOrAddress).toBe('Informe um ENS (.eth) ou endereço válido.')
    }
  })

  it('rejects an over-long note', () => {
    const result = validateCheckoutForm({ ...valid, note: 'x'.repeat(501) }, { kind: 'oneOff' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.note).toBe('A observação aceita até 500 caracteres.')
  })
})

describe('mapServerFieldErrors', () => {
  it('maps contract paths (collector.x, wallet.wallet.x) to form fields', () => {
    expect(
      mapServerFieldErrors({
        'collector.ensName': [{ code: 'ENS_INVALID', message: 'x' }],
        'wallet.wallet.referralCode': [{ code: 'REFERRAL_CODE_INVALID', message: 'x' }],
        'collector.referralCode': [{ code: 'REFERRAL_CODE_INVALID', message: 'x' }],
        quoteId: [{ code: 'REQUIRED', message: 'x' }],
      }),
    ).toEqual({
      ensName: 'Use um nome ENS válido, como nome.eth.',
      referralCode: 'Código de indicação não reconhecido.',
    })
  })

  it('is empty without field errors', () => {
    expect(mapServerFieldErrors(undefined)).toEqual({})
  })
})

describe('FORM_FIELD_ORDER', () => {
  it('lists every field once, in the order they appear on the page', () => {
    expect(new Set(FORM_FIELD_ORDER).size).toBe(FORM_FIELD_ORDER.length)
    expect(FORM_FIELD_ORDER[0]).toBe('displayName')
    expect(Object.keys(emptyForm()).sort()).toEqual([...FORM_FIELD_ORDER].sort())
  })
})
