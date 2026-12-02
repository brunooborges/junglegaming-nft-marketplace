import * as React from 'react'
import { cn } from 'cn'

/**
 * Loading placeholder. Decorative: pair it with a labelled `role="status"` region (see
 * `RoutePending`). The shimmer lives in `index.css` and is disabled for `prefers-reduced-motion`.
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('skeleton-shimmer rounded-md', className)}
      {...props}
    />
  )
}

export { Skeleton }
