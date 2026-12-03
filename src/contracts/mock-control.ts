import * as z from 'zod'
import { IsoDateTimeSchema } from './common'
import { DeclineReasonSchema } from './order'

export const SCENARIO_IDS = [
  'default',
  'catalog-empty',
  'slow',
  'latency-variable',
  'out-of-order',
  'offline',
  'timeout',
  'http-500',
  'http-503',
  'flaky-then-ok',
  'session-expired',
  'session-expire-on-checkout',
  'form-server-validation',
  'favorite-fail',
  'price-changed',
  'edition-sold-out',
  'timeout-after-create',
  'payment-declined',
  'payment-pending-long',
  'wallet-rejected',
  'wallet-disconnect',
] as const
export const ScenarioIdSchema = z.enum(SCENARIO_IDS)
export type ScenarioId = z.infer<typeof ScenarioIdSchema>

export const MockResetRequestSchema = z.object({ scenarios: z.array(ScenarioIdSchema).optional() })
export type MockResetRequest = z.infer<typeof MockResetRequestSchema>

export const MockScenariosRequestSchema = z.object({ scenarios: z.array(ScenarioIdSchema) })
export type MockScenariosRequest = z.infer<typeof MockScenariosRequestSchema>

export const MockStateSchema = z.object({
  scenarios: z.array(ScenarioIdSchema),
  seedVersion: z.number().int().min(1),
  now: IsoDateTimeSchema,
  available: z.array(ScenarioIdSchema),
})
export type MockState = z.infer<typeof MockStateSchema>

export const MockPatchNftRequestSchema = z.object({
  editions: z
    .array(
      z.object({
        id: z.string().min(1),
        price: z.string().optional(),
        available: z.number().int().min(0).optional(),
        status: z.enum(['available', 'sold_out', 'unavailable']).optional(),
      }),
    )
    .min(1),
})
export type MockPatchNftRequest = z.infer<typeof MockPatchNftRequestSchema>

export const MockSettleOrderRequestSchema = z.object({
  status: z.enum(['confirmed', 'declined']),
  declineReason: DeclineReasonSchema.optional(),
})
export type MockSettleOrderRequest = z.infer<typeof MockSettleOrderRequestSchema>

export const MockExpireSessionsRequestSchema = z.object({ userId: z.string().optional() })
export type MockExpireSessionsRequest = z.infer<typeof MockExpireSessionsRequestSchema>

export const MockDuplicateLastRequestSchema = z.object({ type: z.string().min(1).optional() })
export type MockDuplicateLastRequest = z.infer<typeof MockDuplicateLastRequestSchema>

export const MockStaleNftRequestSchema = z.object({ nftId: z.string().min(1) })
export type MockStaleNftRequest = z.infer<typeof MockStaleNftRequestSchema>

export const MockSocketDisconnectRequestSchema = z.object({
  blockReconnectMs: z.number().int().min(0).optional(),
})
export type MockSocketDisconnectRequest = z.infer<typeof MockSocketDisconnectRequestSchema>
