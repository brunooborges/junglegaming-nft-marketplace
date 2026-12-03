import { useCallback, useEffect, useRef, useState } from 'react'

export const SEARCH_DEBOUNCE_MS = 300

export interface SearchDraftOptions {
  delayMs?: number
  locationKey?: string
}

export function useSearchDraft(
  urlQ: string | undefined,
  commit: (text: string) => void,
  { delayMs = SEARCH_DEBOUNCE_MS, locationKey }: SearchDraftOptions = {},
) {
  const [draft, setDraftState] = useState(urlQ ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastKnownUrlQ = useRef(urlQ ?? '')
  const commitRef = useRef(commit)
  const expectEcho = useRef(false)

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
      expectEcho.current = trimmed !== lastKnownUrlQ.current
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

  useEffect(() => {
    if (locationKey === undefined) return
    if (expectEcho.current) {
      expectEcho.current = false
      return
    }
    cancel()
  }, [locationKey, cancel])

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
