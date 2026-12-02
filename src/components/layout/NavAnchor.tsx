import type { ComponentPropsWithRef } from 'react'

export interface NavAnchorProps extends ComponentPropsWithRef<'a'> {
  /** Decided by the layout from the current route; the router's own active matching is ignored. */
  isCurrent?: boolean
}

/**
 * TanStack marks every link whose path matches the location as `aria-current`; several of our
 * links share "/" (Início, Mercado, Buscar), so the current item is decided by the layout instead.
 */
export function NavAnchor({ isCurrent = false, children, ...props }: NavAnchorProps) {
  return (
    <a {...props} aria-current={isCurrent ? 'page' : undefined}>
      {children}
    </a>
  )
}
