import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

interface ComingSoonProps {
  children: ReactNode
  className?: string
}

export function ComingSoon({ children, className }: ComingSoonProps) {
  return (
    <span data-coming-soon="" className={cn('cursor-default opacity-75', className)}>
      {children}
    </span>
  )
}
