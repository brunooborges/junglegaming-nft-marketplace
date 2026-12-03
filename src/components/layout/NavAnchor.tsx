import type { ComponentPropsWithRef } from 'react'

export interface NavAnchorProps extends ComponentPropsWithRef<'a'> {
  isCurrent?: boolean
}

export function NavAnchor({ isCurrent = false, children, ...props }: NavAnchorProps) {
  return (
    <a {...props} aria-current={isCurrent ? 'page' : undefined}>
      {children}
    </a>
  )
}
