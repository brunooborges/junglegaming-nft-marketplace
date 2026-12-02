import { cn } from 'cn'
import type { ReactNode } from 'react'

interface ComingSoonProps {
  children: ReactNode
  className?: string
}

/**
 * Out-of-scope entry (brief §3): plain text, never a link or button, so it cannot fake behaviour.
 * Three cues, because a `title` tooltip does not exist on touch: reduced opacity for sighted users
 * (>= 4.8:1 for text-secondary on every surface, >= 8:1 for foreground; never combine with the
 * `secondary` token, which drops below 4.5:1 at 75 %; ARCHITECTURE.md §16), the tooltip for pointer users, and
 * a screen-reader suffix.
 */
export function ComingSoon({ children, className }: ComingSoonProps) {
  return (
    <span
      data-coming-soon=""
      title="Em breve"
      className={cn('cursor-default opacity-75', className)}
    >
      {children}
      <span className="sr-only"> (em breve)</span>
    </span>
  )
}
