import { useCallback, useEffect, useRef, useState } from 'react'

/** Espera depois da última tecla antes de buscar (S8-g). */
export const SEARCH_DEBOUNCE_MS = 300

/**
 * Rascunho do campo de busca. A digitação não mexe na URL a cada tecla: depois de `delayMs` sem
 * digitar, `commit` recebe o texto aparado. A URL continua sendo a fonte da verdade: quando `urlQ`
 * muda por fora (voltar/avançar), o rascunho a acompanha e o commit pendente é cancelado. O eco do
 * próprio commit (a URL volta com o texto aparado) é reconhecido e não reescreve o que está sendo digitado.
 */
export function useSearchDraft(
  urlQ: string | undefined,
  commit: (text: string) => void,
  delayMs: number = SEARCH_DEBOUNCE_MS,
) {
  const [draft, setDraftState] = useState(urlQ ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastKnownUrlQ = useRef(urlQ ?? '')
  const commitRef = useRef(commit)

  useEffect(() => {
    commitRef.current = commit
  })

  const cancel = useCallback(() => {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = undefined
  }, [])

  const flush = useCallback(
    (text: string) => {
      cancel()
      const trimmed = text.trim()
      lastKnownUrlQ.current = trimmed
      commitRef.current(trimmed)
    },
    [cancel],
  )

  useEffect(() => {
    const next = urlQ ?? ''
    if (next === lastKnownUrlQ.current) return
    lastKnownUrlQ.current = next
    cancel()
    setDraftState(next)
  }, [urlQ, cancel])

  useEffect(() => cancel, [cancel])

  const setDraft = useCallback(
    (text: string) => {
      setDraftState(text)
      cancel()
      timer.current = setTimeout(() => {
        flush(text)
      }, delayMs)
    },
    [cancel, flush, delayMs],
  )

  const commitNow = useCallback(() => {
    flush(draft)
  }, [flush, draft])

  return { draft, setDraft, commitNow }
}
