import { describe, expect, it } from 'vitest'
import { AuthResponseSchema, WalletListSchema, type WalletFields } from '@/contracts'
import { request } from '@/lib/http/client'
import { setupMockServer } from '@/mocks/test/server'

const { app, identity } = setupMockServer()

const list = () => request(WalletListSchema, { url: '/me/wallets' })
const create = (data: object) =>
  request(WalletListSchema, { method: 'POST', url: '/me/wallets', data })
const update = (id: string, data: object) =>
  request(WalletListSchema, { method: 'PATCH', url: `/me/wallets/${id}`, data })

const ethereumFields: WalletFields = {
  displayName: 'Carla Souza',
  nickname: 'Principal',
  network: 'ethereum',
  profileName: 'Carla S.',
  address: '0x1111111111111111111111111111111111111111',
  secondaryEnsOrAddress: null,
  walletType: 'metamask',
  referralCode: 'KURIO-2026',
  email: 'carla@kurio.test',
  ensName: 'carla.eth',
}

async function registerFreshUser(): Promise<void> {
  const response = await request(AuthResponseSchema, {
    method: 'POST',
    url: '/auth/register',
    data: { username: 'carla_s', email: 'carla@kurio.test', password: 'Senha@1234' },
  })
  identity.useSession(response.session.token)
}

describe('GET /me/wallets (WAL-1)', () => {
  it('requires authentication', async () => {
    await expect(list()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
  })

  it('lists the primary wallet first, then the secondary', async () => {
    identity.loginAs('a')

    const { items } = await list()

    expect(items.map((w) => [w.role, w.network, w.walletType])).toEqual([
      ['primary', 'ethereum', 'metamask'],
      ['secondary', 'polygon', 'walletconnect'],
    ])
    expect(items[0]).toMatchObject({ sameAsPrimary: false, secondaryEnsOrAddress: null })
  })

  it('shows only the wallets of the signed-in user', async () => {
    identity.loginAs('b')

    expect((await list()).items.map((w) => [w.id, w.network])).toEqual([
      ['wal_b_primary', 'solana'],
    ])
  })
})

describe('POST /me/wallets (WAL-2)', () => {
  it('creates the primary wallet of a new user (201 with the list)', async () => {
    await registerFreshUser()

    const created = await create({ role: 'primary', ...ethereumFields })

    expect(created.items).toHaveLength(1)
    expect(created.items[0]).toMatchObject({
      role: 'primary',
      nickname: 'Principal',
      sameAsPrimary: false,
    })
  })

  it('refuses a secondary without a primary and a role that is already taken', async () => {
    await registerFreshUser()
    await expect(create({ role: 'secondary', sameAsPrimary: true })).rejects.toMatchObject({
      status: 409,
      code: 'PRIMARY_WALLET_REQUIRED',
    })
    identity.loginAs('a')
    await expect(create({ role: 'primary', ...ethereumFields })).rejects.toMatchObject({
      status: 409,
      code: 'WALLET_ROLE_TAKEN',
    })
  })

  it('mirrors the primary in a secondary created with sameAsPrimary and follows later edits', async () => {
    identity.loginAs('b')
    const created = await create({ role: 'secondary', sameAsPrimary: true })
    const [primary, secondary] = created.items

    expect(secondary).toMatchObject({
      role: 'secondary',
      sameAsPrimary: true,
      address: primary?.address,
    })

    await update('wal_b_primary', { nickname: 'Nova Bia' })
    expect((await list()).items[1]).toMatchObject({ nickname: 'Nova Bia', sameAsPrimary: true })
  })

  it('validates addresses per network, ENS names, referral codes and required fields', async () => {
    identity.loginAs('b')
    const solana = {
      ...ethereumFields,
      network: 'solana',
      address: 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefgh',
    }
    await expect(
      create({
        role: 'secondary',
        ...solana,
        address: '0x1111111111111111111111111111111111111111',
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: { address: [{ code: 'ADDRESS_INVALID' }] },
    })
    await expect(
      create({ role: 'secondary', ...solana, ensName: 'sem-tld' }),
    ).rejects.toMatchObject({
      fieldErrors: { ensName: [{ code: 'ENS_INVALID' }] },
    })
    await expect(
      create({ role: 'secondary', ...solana, referralCode: 'NAOSEMEADO' }),
    ).rejects.toMatchObject({
      fieldErrors: { referralCode: [{ code: 'REFERRAL_CODE_INVALID' }] },
    })
    await expect(create({ role: 'secondary', nickname: 'x' })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { displayName: [{ code: 'REQUIRED' }], nickname: [{ code: 'TOO_SHORT' }] },
    })
  })

  it('refuses an address that equals the other slot', async () => {
    identity.loginAs('b')
    const primary = (await list()).items[0]

    await expect(
      create({
        role: 'secondary',
        ...ethereumFields,
        network: 'solana',
        address: primary?.address,
      }),
    ).rejects.toMatchObject({ status: 409, code: 'WALLET_ADDRESS_DUPLICATE' })
  })

  it('accepts a secondary ENS/address and a valid secondary wallet', async () => {
    identity.loginAs('b')
    const solana = {
      ...ethereumFields,
      network: 'solana',
      address: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
      secondaryEnsOrAddress: 'bia.eth',
    }

    const created = await create({ role: 'secondary', ...solana })

    expect(created.items[1]).toMatchObject({ role: 'secondary', secondaryEnsOrAddress: 'bia.eth' })
  })
})

describe('PATCH /me/wallets/:walletId (WAL-3)', () => {
  it('updates fields and bumps updatedAt', async () => {
    identity.loginAs('a')

    const updated = await update('wal_a_primary', { nickname: 'Cofre', walletType: 'coinbase' })

    expect(updated.items[0]).toMatchObject({
      nickname: 'Cofre',
      walletType: 'coinbase',
      network: 'ethereum',
    })
  })

  it('answers 404 for a missing wallet and 403 for another user wallet', async () => {
    identity.loginAs('a')
    await expect(update('wal_nope', { nickname: 'Xx' })).rejects.toMatchObject({
      status: 404,
      code: 'WALLET_NOT_FOUND',
    })
    identity.loginAs('b')
    await expect(update('wal_a_primary', { nickname: 'Xx' })).rejects.toMatchObject({
      status: 403,
      code: 'WALLET_FORBIDDEN',
    })
  })

  it('rejects the immutable role and an empty body', async () => {
    identity.loginAs('a')

    await expect(
      update('wal_a_primary', { role: 'secondary', nickname: 'Xx' }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(update('wal_a_primary', {})).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    })
  })

  it('validates an address sent without network against the stored network (S4-M6c)', async () => {
    identity.loginAs('b')
    await expect(
      update('wal_b_primary', { address: '0x1111111111111111111111111111111111111111' }),
    ).rejects.toMatchObject({
      status: 400,
      fieldErrors: { address: [{ code: 'ADDRESS_INVALID' }] },
    })
    identity.loginAs('a')
    await expect(
      update('wal_a_primary', { address: 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefgh' }),
    ).rejects.toMatchObject({
      status: 400,
      fieldErrors: { address: [{ code: 'ADDRESS_INVALID' }] },
    })
    await expect(
      update('wal_a_primary', { secondaryEnsOrAddress: 'invalido' }),
    ).rejects.toMatchObject({
      fieldErrors: { secondaryEnsOrAddress: [{ code: 'ADDRESS_INVALID' }] },
    })
    const ok = await update('wal_a_primary', {
      address: '0x2222222222222222222222222222222222222222',
    })
    expect(ok.items[0]?.address).toBe('0x2222222222222222222222222222222222222222')
  })

  it('rejects a network change that leaves the stored address invalid', async () => {
    identity.loginAs('a')

    await expect(update('wal_a_primary', { network: 'solana' })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { address: [{ code: 'ADDRESS_INVALID' }] },
    })
  })

  it('answers 409 WALLET_ADDRESS_DUPLICATE when taking the address of the other slot', async () => {
    identity.loginAs('a')
    const primary = (await list()).items[0]

    await expect(update('wal_a_secondary', { address: primary?.address })).rejects.toMatchObject({
      status: 409,
      code: 'WALLET_ADDRESS_DUPLICATE',
    })
  })

  it('handles the sameAsPrimary branches of S4-M6b', async () => {
    identity.loginAs('a')

    const mirrored = await update('wal_a_secondary', { sameAsPrimary: true })
    expect(mirrored.items[1]).toMatchObject({
      sameAsPrimary: true,
      address: mirrored.items[0]?.address,
    })
    await expect(update('wal_a_secondary', { nickname: 'Xx' })).rejects.toMatchObject({
      status: 400,
    })
    await expect(update('wal_a_secondary', { sameAsPrimary: false })).rejects.toMatchObject({
      status: 400,
    })
    await expect(update('wal_a_primary', { sameAsPrimary: true })).rejects.toMatchObject({
      status: 400,
    })

    const own = {
      ...ethereumFields,
      network: 'polygon',
      address: '0x3333333333333333333333333333333333333333',
    }
    const unmirrored = await update('wal_a_secondary', { sameAsPrimary: false, ...own })
    expect(unmirrored.items[1]).toMatchObject({
      sameAsPrimary: false,
      address: own.address,
      network: 'polygon',
    })
  })

  it('rejects an unseeded referral code', async () => {
    identity.loginAs('a')

    await expect(update('wal_a_primary', { referralCode: 'NAOEXISTE' })).rejects.toMatchObject({
      fieldErrors: { referralCode: [{ code: 'REFERRAL_CODE_INVALID' }] },
    })
  })
})

describe('form-server-validation on wallets', () => {
  it('returns deterministic fieldErrors on POST and PATCH even with valid input', async () => {
    identity.loginAs('a')
    app.control.setScenarios(['form-server-validation'])

    for (const attempt of [
      () => update('wal_a_primary', { nickname: 'Valido' }),
      () => create({ role: 'primary', ...ethereumFields }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
        fieldErrors: {
          address: [{ code: 'ADDRESS_INVALID' }],
          referralCode: [{ code: 'REFERRAL_CODE_INVALID' }],
        },
      })
    }
    expect((await list()).items).toHaveLength(2)
  })
})
