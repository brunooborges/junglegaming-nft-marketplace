import type { AppEvent, NftDetail, Order } from '@/contracts'
import type {
  MockPatchNftRequest,
  MockSettleOrderRequest,
  MockState,
  ScenarioId,
} from '@/contracts/mock-control'
import type { MockApp } from '@/mocks/app'

export interface WindowMock {
  ready: boolean
  reset: (scenarios?: readonly ScenarioId[]) => Promise<void>
  setScenarios: (scenarios: readonly ScenarioId[]) => Promise<void>
  state: () => Promise<MockState>
  patchNft: (nftId: string, request: MockPatchNftRequest) => Promise<NftDetail>
  settleOrder: (orderId: string, request: MockSettleOrderRequest) => Promise<Order>
  disconnectConnection: (connectionId: string) => Promise<void>
  expireSessions: (userId?: string) => Promise<void>

  emitEvent: (event: AppEvent) => Promise<void>

  duplicateLast: (type?: string) => Promise<void>

  staleNft: (nftId: string) => Promise<void>

  disconnectSockets: (options?: { blockReconnectMs?: number }) => Promise<void>
}

declare global {
  interface Window {
    __mock?: WindowMock
  }
}

export function createWindowMock(app: MockApp): WindowMock {
  const { control, lock } = app
  return {
    ready: true,
    reset: (scenarios) =>
      lock.run(() => {
        control.reset(scenarios)
      }),
    setScenarios: (scenarios) =>
      lock.run(() => {
        control.setScenarios(scenarios)
      }),
    state: () => lock.run(() => control.state()),
    patchNft: (nftId, request) => lock.run(() => control.patchNft(nftId, request)),
    settleOrder: (orderId, request) => lock.run(() => control.settleOrder(orderId, request)),
    disconnectConnection: (id) =>
      lock.run(() => {
        control.disconnectConnection(id)
      }),
    expireSessions: (userId) =>
      lock.run(() => {
        control.expireSessions(userId)
      }),
    emitEvent: (event) =>
      lock.run(() => {
        control.emitEvent(event)
      }),
    duplicateLast: (type) =>
      lock.run(() => {
        control.duplicateLast(type)
      }),
    staleNft: (nftId) =>
      lock.run(() => {
        control.staleNft(nftId)
      }),
    disconnectSockets: (options) =>
      lock.run(() => {
        control.disconnectSockets(options?.blockReconnectMs)
      }),
  }
}

export function installWindowMock(app: MockApp, target: Window = window): void {
  target.__mock = createWindowMock(app)
}
