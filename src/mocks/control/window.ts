import type {
  MockPatchNftRequest,
  MockSettleOrderRequest,
  MockState,
  NftDetail,
  Order,
  ScenarioId,
} from '@/contracts'
import type { MockApp } from '@/mocks/app'

/**
 * `window.__mock` (contracts §7): as mesmas operações de controle, agindo no servidor mock (DB e
 * mudanças publicadas), nunca na UI. `ready` só vira `true` depois do worker, dos cenários da URL
 * e do reagendamento de timers: é o sinal que o fixture do Playwright espera.
 */
export interface WindowMock {
  ready: boolean
  reset: (scenarios?: readonly ScenarioId[]) => Promise<void>
  setScenarios: (scenarios: readonly ScenarioId[]) => Promise<void>
  state: () => Promise<MockState>
  patchNft: (nftId: string, request: MockPatchNftRequest) => Promise<NftDetail>
  settleOrder: (orderId: string, request: MockSettleOrderRequest) => Promise<Order>
  disconnectConnection: (connectionId: string) => Promise<void>
  expireSessions: (userId?: string) => Promise<void>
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
  }
}

export function installWindowMock(app: MockApp, target: Window = window): void {
  target.__mock = createWindowMock(app)
}
