import { useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { isAuthPath } from '@/lib/paths'

export const MAIN_CONTENT_ID = 'conteudo'

export function RouteAnnouncer() {
  const pathname = useRouterState({ select: (state) => state.resolvedLocation?.pathname })
  const previousPathname = useRef<string | undefined>(undefined)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (pathname === undefined) return
    const previous = previousPathname.current
    previousPathname.current = pathname
    if (previous === undefined || previous === pathname) return

    const dialogOwnsFocus =
      isAuthPath(pathname) && document.querySelector('[data-auth-dialog]') !== null
    if (!dialogOwnsFocus) {
      document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true })
    }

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
