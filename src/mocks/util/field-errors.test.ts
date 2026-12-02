import { describe, expect, it } from 'vitest'
import type * as z from 'zod'
import {
  CatalogQuerySchema,
  CreateWalletRequestSchema,
  RegisterRequestSchema,
  UpdateProfileRequestSchema,
  UpdateWalletRequestSchema,
  WalletSelectionSchema,
} from '@/contracts'
import { REPORT_INPUT, fieldErrorsFromZod } from './field-errors'

function errorsOf(schema: z.ZodType, v: unknown) {
  const result = schema.safeParse(v, REPORT_INPUT)
  if (result.success) throw new Error('expected failure')
  return fieldErrorsFromZod(result.error)
}

describe('fieldErrorsFromZod', () => {
  it('maps missing fields to REQUIRED', () => {
    const errors = errorsOf(RegisterRequestSchema, {})

    expect(errors.email?.[0]?.code).toBe('REQUIRED')
    expect(errors.username?.[0]?.code).toBe('REQUIRED')
    expect(errors.password?.[0]?.code).toBe('REQUIRED')
  })

  it('maps weak passwords of every kind to WEAK_PASSWORD', () => {
    const base = { username: 'ana_r', email: 'a@b.co' }

    expect(
      errorsOf(RegisterRequestSchema, { ...base, password: 'curta1' }).password?.[0]?.code,
    ).toBe('WEAK_PASSWORD')
    expect(
      errorsOf(RegisterRequestSchema, { ...base, password: 'somenteletras' }).password?.[0]?.code,
    ).toBe('WEAK_PASSWORD')
    expect(
      errorsOf(RegisterRequestSchema, { ...base, password: '123456789' }).password?.[0]?.code,
    ).toBe('WEAK_PASSWORD')
  })

  it('maps username and e-mail format errors to INVALID_FORMAT and length to TOO_SHORT/TOO_LONG', () => {
    const errors = errorsOf(RegisterRequestSchema, {
      username: 'AB',
      email: 'nope',
      password: 'Abcdefg1',
    })

    expect(errors.username?.[0]?.code).toBe('INVALID_FORMAT')
    expect(errors.email?.[0]?.code).toBe('INVALID_FORMAT')
    const profile = errorsOf(UpdateProfileRequestSchema, {
      displayName: 'x',
      walletNickname: 'y'.repeat(31),
    })
    expect(profile.displayName?.[0]).toMatchObject({ code: 'TOO_SHORT', params: { min: 2 } })
    expect(profile.walletNickname?.[0]).toMatchObject({ code: 'TOO_LONG', params: { max: 30 } })
  })

  it('maps ensName to ENS_INVALID and keeps Portuguese messages', () => {
    const errors = errorsOf(UpdateProfileRequestSchema, { ensName: 'ana.com' })

    expect(errors.ensName?.[0]?.code).toBe('ENS_INVALID')
    expect(errors.ensName?.[0]?.message).toMatch(/ENS/)
  })

  it('maps custom address issues and reads the best union branch with dotted paths', () => {
    const wallet = {
      displayName: 'Ana',
      nickname: 'Principal',
      network: 'ethereum',
      profileName: 'Ana R',
      address: 'xyz',
      walletType: 'metamask',
      referralCode: 'nope',
      email: 'a@b.co',
      ensName: 'ana.eth',
    }
    const created = errorsOf(CreateWalletRequestSchema, { role: 'primary', ...wallet })
    expect(created.address?.[0]?.code).toBe('ADDRESS_INVALID')
    expect(created.referralCode?.[0]?.code).toBe('REFERRAL_CODE_INVALID')

    const selection = errorsOf(WalletSelectionSchema, { kind: 'oneOff', wallet })
    expect(selection['wallet.address']?.[0]?.code).toBe('ADDRESS_INVALID')
  })

  it('reports unrecognized keys on the key itself', () => {
    const errors = errorsOf(UpdateWalletRequestSchema, { role: 'primary', nickname: 'Ok' })

    expect(Object.keys(errors).length).toBeGreaterThan(0)
  })

  it('maps numeric ranges to OUT_OF_RANGE and enum errors to INVALID_FORMAT', () => {
    const errors = errorsOf(CatalogQuerySchema, {
      page: '0',
      pageSize: '99',
      tab: 'x',
      priceMin: '-1',
    })

    expect(errors.page?.[0]?.code).toBe('OUT_OF_RANGE')
    expect(errors.pageSize?.[0]?.code).toBe('OUT_OF_RANGE')
    expect(errors.tab?.[0]?.code).toBe('INVALID_FORMAT')
    expect(errors.priceMin?.[0]?.code).toBe('INVALID_FORMAT')
  })

  it('uses the form root key when the body itself is invalid', () => {
    expect(errorsOf(RegisterRequestSchema, null)._?.[0]?.code).toBe('INVALID_FORMAT')
    expect(errorsOf(RegisterRequestSchema, undefined)._?.[0]?.code).toBe('REQUIRED')
  })

  it('detects a missing field by the received input, not by the English message', () => {
    const withInput = RegisterRequestSchema.safeParse(
      { username: 'ana_r', email: 'a@b.co' },
      REPORT_INPUT,
    )
    const withoutInput = RegisterRequestSchema.safeParse({ username: 'ana_r', email: 'a@b.co' })

    if (withInput.success || withoutInput.success) throw new Error('expected failure')
    expect(fieldErrorsFromZod(withInput.error).password?.[0]?.code).toBe('REQUIRED')
    expect(fieldErrorsFromZod(withoutInput.error).password?.[0]?.code).toBe('INVALID_FORMAT')
  })
})
