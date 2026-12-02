import type { MockApp } from '@/mocks/app'
import { dropConnectionInDraft, settleOrderInDraft } from './orders-settle'

/**
 * Manutenção do servidor mock. Liquidação de pedidos e queda de conexões são **preguiçosas**:
 * `run()` abre cada corpo de rota (sob o lock) e liquida tudo que já venceu, comparando com
 * `Date.now()`. Os timers fazem o mesmo ao vivo (para o evento chegar na hora); se a página
 * recarregou, o boot reagenda (`scheduleAll`) e a próxima leitura liquida o que ficou para trás.
 */

export interface Upkeep {
  /** Síncrono; chamar sempre dentro do lock. */
  run: () => void
  schedule: (atMs: number) => void
  scheduleAll: () => void
  dispose: () => void
}

export function createUpkeep(app: MockApp): Upkeep {
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const run = (): void => {
    const nowMs = Date.now()
    const state = app.db.read()
    const dueOrders = Object.values(state.orders).filter(
      (record) =>
        record.order.status === 'pending' &&
        record.settleAtMs !== null &&
        record.settleAtMs <= nowMs,
    )
    const dueConnections = Object.values(state.connections).filter(
      (connection) =>
        connection.status === 'connected' &&
        connection.dropAtMs !== null &&
        connection.dropAtMs <= nowMs,
    )
    if (dueOrders.length === 0 && dueConnections.length === 0) return
    app.db.transaction((draft, emit) => {
      for (const record of dueOrders) {
        settleOrderInDraft(draft, record.order.id, record.outcome, record.settleAtMs ?? nowMs, emit)
      }
      for (const connection of dueConnections) {
        dropConnectionInDraft(draft, connection.id, 'provider', connection.dropAtMs ?? nowMs, emit)
      }
    })
  }

  const schedule = (atMs: number): void => {
    const generation = app.db.generation()
    const timer = setTimeout(
      () => {
        timers.delete(timer)
        if (app.db.generation() !== generation) return
        app.lock.run(run).catch((error: unknown) => {
          console.error('[mock] manutenção agendada falhou', error)
        })
      },
      Math.max(0, atMs - Date.now()),
    )
    timers.add(timer)
  }

  return {
    run,
    schedule,
    scheduleAll() {
      const state = app.db.read()
      for (const record of Object.values(state.orders)) {
        if (record.order.status === 'pending' && record.settleAtMs !== null)
          schedule(record.settleAtMs)
      }
      for (const connection of Object.values(state.connections)) {
        if (connection.status === 'connected' && connection.dropAtMs !== null) {
          schedule(connection.dropAtMs)
        }
      }
    },
    dispose() {
      for (const timer of timers) clearTimeout(timer)
      timers.clear()
    },
  }
}
