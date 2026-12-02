import * as z from 'zod'
import { IsoDateTimeSchema } from './common'
import { DeclineReasonSchema } from './order'

/**
 * Controle do mock (docs/contracts.md §7): ids de cenário e corpos de MOCK-1..MOCK-5.
 * Existe só com `VITE_ENABLE_MOCKS=true`; o painel de dev (Passo 15) lê `MockStateSchema` sem
 * importar `src/mocks`.
 */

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

/** MOCK-1. Sem `scenarios`, mantém os cenários ativos (S5-c). */
export const MockResetRequestSchema = z.object({ scenarios: z.array(ScenarioIdSchema).optional() })
export type MockResetRequest = z.infer<typeof MockResetRequestSchema>

/** MOCK-3. */
export const MockScenariosRequestSchema = z.object({ scenarios: z.array(ScenarioIdSchema) })
export type MockScenariosRequest = z.infer<typeof MockScenariosRequestSchema>

/** MOCK-2. `available` lista todos os ids (S5-Q2: campo aditivo). */
export const MockStateSchema = z.object({
  scenarios: z.array(ScenarioIdSchema),
  seedVersion: z.number().int().min(1),
  now: IsoDateTimeSchema,
  available: z.array(ScenarioIdSchema),
})
export type MockState = z.infer<typeof MockStateSchema>

/** MOCK-4: muta edições do NFT. */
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

/** MOCK-5. */
export const MockSettleOrderRequestSchema = z.object({
  status: z.enum(['confirmed', 'declined']),
  declineReason: DeclineReasonSchema.optional(),
})
export type MockSettleOrderRequest = z.infer<typeof MockSettleOrderRequestSchema>

/** MOCK-10. */
export const MockExpireSessionsRequestSchema = z.object({ userId: z.string().optional() })
export type MockExpireSessionsRequest = z.infer<typeof MockExpireSessionsRequestSchema>

/** MOCK-7: reemite o último envelope (do tipo dado, se houver) com o MESMO `eventId`. */
export const MockDuplicateLastRequestSchema = z.object({ type: z.string().min(1).optional() })
export type MockDuplicateLastRequest = z.infer<typeof MockDuplicateLastRequestSchema>

/** MOCK-8: `nft.updated` antigo (`version − 1`) do NFT. */
export const MockStaleNftRequestSchema = z.object({ nftId: z.string().min(1) })
export type MockStaleNftRequest = z.infer<typeof MockStaleNftRequestSchema>

/** MOCK-9: fecha os sockets; `blockReconnectMs` (padrão 0) recusa reconexões pelo período. */
export const MockSocketDisconnectRequestSchema = z.object({
  blockReconnectMs: z.number().int().min(0).optional(),
})
export type MockSocketDisconnectRequest = z.infer<typeof MockSocketDisconnectRequestSchema>
