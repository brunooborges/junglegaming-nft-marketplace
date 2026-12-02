import type {
  AppEvent,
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
  /** Entrega um envelope (validado pelo contrato) às salas do servidor mock. */
  emitEvent: (event: AppEvent) => Promise<void>
  /** MOCK-7: reemite o último envelope (do tipo dado) com o mesmo `eventId`. */
  duplicateLast: (type?: string) => Promise<void>
  /** MOCK-8: `nft.updated` com `version − 1` e o snapshot anterior. */
  staleNft: (nftId: string) => Promise<void>
  /** MOCK-9: fecha os sockets; recusa reconexão por `blockReconnectMs`. */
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
