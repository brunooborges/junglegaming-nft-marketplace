import { useCallback, useSyncExternalStore } from 'react'

/** Segue um media query (ex.: diálogo no desktop, página no mobile). No servidor/sem `matchMedia`: falso. */
export function useMediaQuery(query: string): boolean {
  // `subscribe` estável por `query`: com uma função nova a cada render o React reassinaria toda vez.
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => {
        list.removeEventListener('change', onChange)
      }
    },
    [query],
  )
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query])
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
