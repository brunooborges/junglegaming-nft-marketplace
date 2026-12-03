import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MockStateSchema, type MockState, type ScenarioId } from '@/contracts/mock-control'
import { request, requestNoContent } from '@/lib/http/client'

const DEFAULT_SCENARIO: ScenarioId = 'default'

const HIDE_KEY = 'kurio-dev-panel'

function isHiddenByStorage(): boolean {
  try {
    return window.localStorage.getItem(HIDE_KEY) === 'hidden'
  } catch {
    return false
  }
}

type Load =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; state: MockState }
  | { kind: 'error'; state: MockState | null }

const fetchState = () => request(MockStateSchema, { method: 'GET', url: '/__mock/state' })
const putScenarios = (scenarios: ScenarioId[]) =>
  requestNoContent({ method: 'PUT', url: '/__mock/scenarios', data: { scenarios } })
const postReset = (scenarios?: ScenarioId[]) =>
  requestNoContent({ method: 'POST', url: '/__mock/reset', data: scenarios ? { scenarios } : {} })

function reloadPage() {
  window.location.reload()
}

const PANEL_BUTTON =
  'rounded-md border border-border-soft px-3 py-1.5 text-xs text-text-primary hover:bg-surface-raised aria-disabled:opacity-50'

export interface ScenarioPanelProps {
  onReset?: () => void
}

export function ScenarioPanel({ onReset = reloadPage }: ScenarioPanelProps) {
  const [open, setOpen] = useState(false)
  const [load, setLoad] = useState<Load>({ kind: 'idle' })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const [hidden] = useState(isHiddenByStorage)

  const state = load.kind === 'ready' || load.kind === 'error' ? load.state : null

  const refresh = useCallback(async () => {
    setLoad((current) => (current.kind === 'ready' ? current : { kind: 'loading' }))
    try {
      setLoad({ kind: 'ready', state: await fetchState() })
    } catch {
      setLoad((current) => ({
        kind: 'error',
        state: current.kind === 'ready' ? current.state : null,
      }))
    }
  }, [])

  const run = useCallback(
    async (action: () => Promise<void>, after: () => Promise<void> | void) => {
      setBusy(true)
      setFailed(false)
      try {
        await action()
        await after()
      } catch {
        setFailed(true)
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape' || !rootRef.current?.contains(document.activeElement)) return
      setOpen(false)
      toggleRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function toggleOpen() {
    const next = !open
    setOpen(next)
    if (next && load.kind !== 'ready') void refresh()
  }

  function toggleScenario(id: ScenarioId, enabled: boolean) {
    if (!state || busy) return
    const active = state.scenarios.filter((current) => current !== id)
    const next = enabled ? [...active, id] : active
    void run(() => putScenarios(next), refresh)
  }

  function resetWith(scenarios: ScenarioId[] | undefined) {
    if (!busy) void run(() => postReset(scenarios), onReset)
  }

  const active = state?.scenarios ?? []
  const choices = (state?.available ?? []).filter((id) => id !== DEFAULT_SCENARIO)

  if (hidden) return null

  return createPortal(
    <div
      className="fixed top-24 right-2 z-50 flex flex-col-reverse items-end gap-2 md:top-auto md:right-auto md:bottom-4 md:left-4 md:flex-col md:items-start"
      ref={rootRef}
      data-dev-panel="scenarios"
    >
      {open && (
        <section
          id={panelId}
          aria-label="Cenários do mock"
          className="flex max-h-[calc(100dvh-26rem)] w-72 max-w-[calc(100vw-1rem)] flex-col gap-3 overflow-y-auto rounded-xl border border-border-soft bg-surface-card p-4 text-xs text-text-primary shadow-[0_0_10px_rgb(10_6_4/0.45)] md:max-h-[70dvh]"
        >
          <p className="text-text-secondary">
            {active.length === 0 ? 'Padrão (nenhum cenário ativo)' : `Ativos: ${active.join(', ')}`}
          </p>

          {load.kind === 'loading' && !state && <p role="status">Carregando…</p>}
          {load.kind === 'error' && (
            <div role="alert" className="flex flex-col gap-2 text-text-accent">
              <p>Não foi possível ler o estado do mock.</p>
              <button type="button" className={PANEL_BUTTON} onClick={() => void refresh()}>
                Tentar de novo
              </button>
            </div>
          )}
          {failed && (
            <p role="alert" className="text-text-accent">
              Não foi possível concluir a ação no servidor mock.
            </p>
          )}

          {choices.length > 0 && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-text-secondary">Cenários</legend>
              {choices.map((id) => (
                <label key={id} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    name={id}
                    checked={active.includes(id)}
                    aria-disabled={busy}
                    onChange={(event) => {
                      toggleScenario(id, event.target.checked)
                    }}
                    className="size-4 accent-primary"
                  />
                  <span>{id}</span>
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={PANEL_BUTTON}
              aria-disabled={busy}
              onClick={() => {
                resetWith(undefined)
              }}
            >
              Restaurar dados
            </button>
            <button
              type="button"
              className={PANEL_BUTTON}
              aria-disabled={busy}
              onClick={() => {
                resetWith([DEFAULT_SCENARIO])
              }}
            >
              Restaurar tudo (padrão)
            </button>
          </div>
        </section>
      )}
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggleOpen}
        className="rounded-full border border-border-soft bg-surface-card px-3 py-1.5 text-xs text-text-primary shadow-[0_0_10px_rgb(10_6_4/0.45)] hover:bg-surface-raised"
      >
        Cenários do mock
      </button>
    </div>,
    document.body,
  )
}
