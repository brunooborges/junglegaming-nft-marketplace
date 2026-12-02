import {
  CreateWalletRequestSchema,
  UpdateWalletRequestSchema,
  WalletListSchema,
  type CreateWalletRequest,
  type FieldErrors,
  type UpdateWalletRequest,
  type WalletFields,
} from '@/contracts'
import type { MockApp } from '@/mocks/app'
import type { MockDbState, WalletRecord } from '@/mocks/db/types'
import {
  addressProblems,
  effectiveFields,
  sameAddress,
  userWallets,
  walletFields,
  walletListView,
} from '@/mocks/domain/wallets'
import { formValidationErrors } from '@/mocks/scenarios/registry'
import { fieldError } from '@/mocks/util/field-errors'
import { MockHttpError, httpError } from '@/mocks/util/http-error'
import { nextId } from '@/mocks/util/sequence-ids'
import { parseBody, route, type RouteContext } from './route'
import { getOwn } from '@/mocks/util/own'

function userIdOf(ctx: RouteContext): string {
  const id = ctx.auth.user?.id
  if (!id) throw httpError.unauthorized()
  return id
}

function invalid(fieldErrors: FieldErrors): MockHttpError {
  return httpError.badRequest('VALIDATION_ERROR', { fieldErrors })
}

/** `form-server-validation`: 400 determinístico mesmo com entrada válida. */
function guardScenario(app: MockApp, routeId: string): void {
  const errors = app.scenarios.isActive('form-server-validation')
    ? formValidationErrors(routeId)
    : undefined
  if (errors) throw invalid(errors)
}

function assertReferral(state: MockDbState, code: string | undefined): void {
  if (code !== undefined && !state.referralCodes.includes(code)) {
    throw invalid({ referralCode: [fieldError('REFERRAL_CODE_INVALID')] })
  }
}

function assertNoDuplicate(
  state: MockDbState,
  userId: string,
  walletId: string | null,
  address: string,
): void {
  const clash = userWallets(state, userId).some(
    (wallet) =>
      wallet.id !== walletId && !wallet.sameAsPrimary && sameAddress(wallet.address, address),
  )
  if (clash) {
    throw new MockHttpError(409, 'WALLET_ADDRESS_DUPLICATE', {
      fieldErrors: { address: [fieldError('ADDRESS_INVALID')] },
    })
  }
}

function newRecord(
  draft: MockDbState,
  userId: string,
  body: CreateWalletRequest,
  nowIso: string,
): WalletRecord {
  const base = { id: nextId(draft, 'wal'), userId, createdAt: nowIso, updatedAt: nowIso }
  if (body.sameAsPrimary === true) {
    const primary = userWallets(draft, userId).find((wallet) => wallet.role === 'primary')
    if (!primary) throw httpError.conflict('PRIMARY_WALLET_REQUIRED')
    return { ...base, ...walletFields(primary), role: 'secondary', sameAsPrimary: true }
  }
  const fields = body as WalletFields
  return {
    ...base,
    ...walletFields({ ...fields, secondaryEnsOrAddress: fields.secondaryEnsOrAddress ?? null }),
    role: body.role,
    sameAsPrimary: false,
  }
}

function create(
  draft: MockDbState,
  userId: string,
  body: CreateWalletRequest,
  nowIso: string,
): void {
  const wallets = userWallets(draft, userId)
  if (body.role === 'secondary' && !wallets.some((wallet) => wallet.role === 'primary')) {
    throw httpError.conflict('PRIMARY_WALLET_REQUIRED')
  }
  if (wallets.some((wallet) => wallet.role === body.role)) {
    throw httpError.conflict('WALLET_ROLE_TAKEN')
  }
  if (body.sameAsPrimary !== true) {
    assertReferral(draft, body.referralCode)
    assertNoDuplicate(draft, userId, null, body.address)
  }
  const record = newRecord(draft, userId, body, nowIso)
  draft.wallets[record.id] = record
}

function mergedFields(
  record: WalletRecord,
  body: UpdateWalletRequest,
  state: MockDbState,
): WalletFields {
  const entries = Object.entries(body as Record<string, unknown>)
  if (entries.some(([key, value]) => key === 'sameAsPrimary' && value === true)) {
    return effectiveFields(state, record)
  }
  const current = walletFields(record)
  const patch = Object.fromEntries(
    entries.filter(([key, value]) => key !== 'sameAsPrimary' && value !== undefined),
  )
  return { ...current, ...patch }
}

function update(
  draft: MockDbState,
  userId: string,
  walletId: string,
  body: UpdateWalletRequest,
  nowIso: string,
): void {
  const record = getOwn(draft.wallets, walletId)
  if (!record) throw httpError.notFound('WALLET_NOT_FOUND')
  if (record.userId !== userId) throw httpError.forbidden('WALLET_FORBIDDEN')

  const mirror = 'sameAsPrimary' in body ? body.sameAsPrimary : undefined
  if (mirror === true && record.role === 'primary') {
    throw invalid({ sameAsPrimary: [fieldError('INVALID_FORMAT')] })
  }
  if (mirror === undefined && record.sameAsPrimary) {
    // Carteira espelhada: para editar, desfaça o espelhamento enviando todos os campos.
    throw invalid({ sameAsPrimary: [fieldError('INVALID_FORMAT')] })
  }
  if (mirror === true) {
    Object.assign(record, effectiveFields(draft, record), {
      sameAsPrimary: true,
      updatedAt: nowIso,
    })
    return
  }

  const merged = mergedFields(record, body, draft)
  const problems = addressProblems(merged)
  if (problems.length > 0) {
    throw invalid(Object.fromEntries(problems.map((key) => [key, [fieldError('ADDRESS_INVALID')]])))
  }
  assertReferral(draft, 'referralCode' in body ? body.referralCode : undefined)
  assertNoDuplicate(draft, userId, record.id, merged.address)
  Object.assign(record, merged, { sameAsPrimary: false, updatedAt: nowIso })
}

/** WAL-1..WAL-3 (contracts §4.9). */
export function walletHandlers(app: MockApp) {
  const { db } = app

  return [
    route(
      app,
      'get',
      '/me/wallets',
      'WAL-1',
      (ctx) => ({ body: walletListView(db.read(), userIdOf(ctx)) }),
      { auth: 'A', schema: WalletListSchema },
    ),

    route(
      app,
      'post',
      '/me/wallets',
      'WAL-2',
      async (ctx) => {
        const userId = userIdOf(ctx)
        guardScenario(app, 'WAL-2')
        const body = parseBody(CreateWalletRequestSchema, await ctx.json())
        db.transaction((draft) => {
          create(draft, userId, body, new Date(ctx.nowMs).toISOString())
        })
        return { status: 201, body: walletListView(db.read(), userId) }
      },
      { auth: 'A', schema: WalletListSchema },
    ),

    route(
      app,
      'patch',
      '/me/wallets/:walletId',
      'WAL-3',
      async (ctx) => {
        const userId = userIdOf(ctx)
        guardScenario(app, 'WAL-3')
        const body = parseBody(UpdateWalletRequestSchema, await ctx.json())
        db.transaction((draft) => {
          update(draft, userId, ctx.param('walletId'), body, new Date(ctx.nowMs).toISOString())
        })
        return { body: walletListView(db.read(), userId) }
      },
      { auth: 'A', schema: WalletListSchema },
    ),
  ]
}
