import { useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

export const MAIN_CONTENT_ID = 'conteudo'

/**
 * After a client-side navigation to a different path, announces the new document title in a
 * polite live region and moves focus to the main content. Nothing happens on the first load
 * (the browser already announces a real page load) or for hash/search-only changes. The region is
 * cleared before each announcement so that identical consecutive titles are announced again.
 */
export function RouteAnnouncer() {
  const pathname = useRouterState({ select: (state) => state.resolvedLocation?.pathname })
  const previousPathname = useRef<string | undefined>(undefined)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (pathname === undefined) return
    const previous = previousPathname.current
    previousPathname.current = pathname
    if (previous === undefined || previous === pathname) return

    document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true })

    // Clear first, then set the title on the next frame: a screen reader only announces a change,
    // so two consecutive pages with the same title would otherwise stay silent. Reading the title
    // in the frame (not in this effect) also lets the new route's <title> land in the document.
    setMessage('')
    const frame = requestAnimationFrame(() => {
      setMessage(document.title)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [pathname])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="route-announcer"
      className="sr-only"
    >
      {message}
    </div>
  )
}
