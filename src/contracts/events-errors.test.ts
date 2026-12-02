import { describe, expect, it } from 'vitest'
import {
  ApiErrorBodySchema,
  CLIENT_ERROR_CODES,
  ERROR_CODES,
  ErrorCodeSchema,
  EventSchema,
  FIELD_ERROR_CODES,
  FieldErrorSchema,
  NftUpdatedEventSchema,
  OrderUpdatedEventSchema,
  WalletDisconnectedEventSchema,
} from './index'

const base = {
  eventId: '3b241101-e2bb-4255-8caf-4136c566a962',
  occurredAt: '2026-06-01T12:00:00.000Z',
  version: 2,
}

const nftUpdated = {
  ...base,
  type: 'nft.updated',
  resource: { kind: 'nft', id: 'nft_001' },
  userId: null,
  payload: {
    price: '0.08',
    status: 'available',
    totalAvailable: 10,
    editions: [
      {
        id: 'nft_001-open',
        price: '0.08',
        available: 10,
        status: 'available',
        unavailableReason: null,
      },
      {
        id: 'nft_001-1of1',
        price: null,
        available: 0,
        status: 'unavailable',
        unavailableReason: 'PAUSED',
      },
    ],
    changed: ['price', 'availability'],
    reason: 'reserved',
  },
}

const orderUpdated = {
  ...base,
  type: 'order.updated',
  resource: { kind: 'order', id: 'ord_1' },
  userId: 'usr_a',
  payload: {
    status: 'confirmed',
    updatedAt: '2026-06-01T12:00:03.000Z',
    declineReason: null,
    receipt: {
      txHash: `0x${'ab'.repeat(32)}`,
      explorerPath: '/explorer/tx/x',
      blockNumber: 1,
      confirmedAt: '2026-06-01T12:00:03.000Z',
    },
  },
}

const walletDisconnected = {
  ...base,
  type: 'wallet.disconnected',
  resource: { kind: 'wallet-connection', id: 'wc_1' },
  userId: 'usr_a',
  payload: {
    walletId: null,
    walletKey: 'oneoff:ethereum:0xabc',
    network: 'ethereum',
    reason: 'provider',
    disconnectedAt: '2026-06-01T12:00:02.000Z',
  },
}

describe('event schemas', () => {
  it('accepts each event type and narrows by `type`', () => {
    for (const event of [nftUpdated, orderUpdated, walletDisconnected]) {
      const parsed = EventSchema.parse(event)

      expect(parsed.type).toBe(event.type)
    }
    expect(NftUpdatedEventSchema.safeParse(nftUpdated).success).toBe(true)
    expect(OrderUpdatedEventSchema.safeParse(orderUpdated).success).toBe(true)
    expect(WalletDisconnectedEventSchema.safeParse(walletDisconnected).success).toBe(true)
  })

  it('discriminates the payload by type at the type level', () => {
    const parsed = EventSchema.parse(nftUpdated)

    if (parsed.type === 'nft.updated') {
      expect(parsed.payload.editions).toHaveLength(2)
    } else {
      expect.unreachable('expected nft.updated')
    }
  })

  it.each([
    ['unknown type', { ...nftUpdated, type: 'nft.deleted' }],
    ['type/resource mismatch', { ...nftUpdated, resource: { kind: 'order', id: 'x' } }],
    ['non-uuid eventId', { ...nftUpdated, eventId: 'evt-1' }],
    ['missing eventId', { ...nftUpdated, eventId: undefined }],
    ['version 0', { ...nftUpdated, version: 0 }],
    ['fractional version', { ...nftUpdated, version: 1.5 }],
    ['undefined userId', { ...nftUpdated, userId: undefined }],
    ['bad occurredAt', { ...nftUpdated, occurredAt: 'now' }],
    [
      'numeric price in payload',
      { ...nftUpdated, payload: { ...nftUpdated.payload, price: 0.08 } },
    ],
    ['bad reason', { ...nftUpdated, payload: { ...nftUpdated.payload, reason: 'vibes' } }],
    [
      'bad changed entry',
      { ...nftUpdated, payload: { ...nftUpdated.payload, changed: ['colour'] } },
    ],
    ['missing payload', { ...nftUpdated, payload: undefined }],
  ])('rejects %s', (_label, event) => {
    expect(EventSchema.safeParse(event).success).toBe(false)
  })

  it('rejects an order event with an unknown status and a wallet event with a bad reason', () => {
    expect(
      EventSchema.safeParse({
        ...orderUpdated,
        payload: { ...orderUpdated.payload, status: 'lost' },
      }).success,
    ).toBe(false)
    expect(
      EventSchema.safeParse({
        ...walletDisconnected,
        payload: { ...walletDisconnected.payload, reason: 'user' },
      }).success,
    ).toBe(false)
  })

  it('requires the order event receipt if and only if the status is confirmed', () => {
    const { receipt } = orderUpdated.payload
    const withPayload = (payload: Record<string, unknown>) => ({
      ...orderUpdated,
      payload: { ...orderUpdated.payload, ...payload },
    })

    expect(EventSchema.safeParse(withPayload({ receipt: null })).success).toBe(false)
    expect(EventSchema.safeParse(withPayload({ status: 'pending' })).success).toBe(false)
    expect(
      EventSchema.safeParse(
        withPayload({ status: 'declined', receipt: null, declineReason: 'risk_declined' }),
      ).success,
    ).toBe(true)
    expect(EventSchema.safeParse(withPayload({ receipt })).success).toBe(true)
  })

  it('rejects garbage', () => {
    for (const value of [null, undefined, 'event', 42, [], {}]) {
      expect(EventSchema.safeParse(value).success).toBe(false)
    }
  })
})

describe('error contract', () => {
  const body = (extra: Record<string, unknown> = {}) => ({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Dados inválidos.',
      status: 400,
      requestId: 'req-1',
      ...extra,
    },
  })

  it('lists every code from docs/contracts.md §2 once', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length)
    for (const code of [
      'VALIDATION_ERROR',
      'INVALID_QUERY',
      'COUPON_INVALID',
      'INVALID_CREDENTIALS',
      'UNAUTHENTICATED',
      'SESSION_EXPIRED',
      'QUOTE_STALE',
      'WALLET_DISCONNECTED',
      'ORDER_NOT_PENDING',
      'INTERNAL_ERROR',
      'SERVICE_UNAVAILABLE',
    ]) {
      expect(ERROR_CODES).toContain(code)
    }
    expect(ERROR_CODES).toHaveLength(44)
  })

  it('keeps client-only codes separate from server codes', () => {
    expect(CLIENT_ERROR_CODES).toEqual([
      'NETWORK_ERROR',
      'TIMEOUT',
      'ABORTED',
      'SCHEMA_MISMATCH',
      'UNKNOWN_ERROR',
    ])
    for (const code of CLIENT_ERROR_CODES) expect(ERROR_CODES).not.toContain(code)
    expect(ErrorCodeSchema.safeParse('TIMEOUT').success).toBe(false)
  })

  it('lists the field error codes', () => {
    expect(FIELD_ERROR_CODES).toContain('INVALID_CURRENT_PASSWORD')
    expect(FIELD_ERROR_CODES).toHaveLength(15)
  })

  it('accepts an error body with fieldErrors, details and params', () => {
    const parsed = ApiErrorBodySchema.parse(
      body({
        fieldErrors: {
          'collector.ensName': [
            { code: 'ENS_INVALID', message: 'ENS inválido', params: { max: 3, a: 'b' } },
          ],
        },
        details: { available: 2 },
      }),
    )

    expect(parsed.error.fieldErrors?.['collector.ensName']?.[0]?.code).toBe('ENS_INVALID')
    expect(parsed.error.details).toEqual({ available: 2 })
  })

  it('requires retryAfterMs on 503 only', () => {
    const unavailable = { code: 'SERVICE_UNAVAILABLE', status: 503 }

    expect(ApiErrorBodySchema.safeParse(body(unavailable)).success).toBe(false)
    expect(ApiErrorBodySchema.safeParse(body({ ...unavailable, retryAfterMs: 1000 })).success).toBe(
      true,
    )
    expect(
      ApiErrorBodySchema.safeParse(body({ code: 'INTERNAL_ERROR', status: 500 })).success,
    ).toBe(true)
  })

  it.each([
    ['unknown code', { code: 'RATE_LIMITED' }],
    ['missing message', { message: undefined }],
    ['missing requestId', { requestId: undefined }],
    ['string status', { status: '400' }],
    ['bad field error code', { fieldErrors: { a: [{ code: 'NOPE', message: 'x' }] } }],
    ['fieldErrors not a list', { fieldErrors: { a: { code: 'REQUIRED', message: 'x' } } }],
    ['negative retryAfterMs', { retryAfterMs: -1 }],
  ])('rejects %s', (_label, patch) => {
    expect(ApiErrorBodySchema.safeParse(body(patch)).success).toBe(false)
  })

  it('rejects a body without the error envelope', () => {
    expect(ApiErrorBodySchema.safeParse({ code: 'VALIDATION_ERROR' }).success).toBe(false)
    expect(ApiErrorBodySchema.safeParse(null).success).toBe(false)
  })

  it('validates single field errors', () => {
    expect(FieldErrorSchema.safeParse({ code: 'REQUIRED', message: 'Obrigatório' }).success).toBe(
      true,
    )
    expect(FieldErrorSchema.safeParse({ code: 'REQUIRED' }).success).toBe(false)
  })
})
