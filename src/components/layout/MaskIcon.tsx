import { cn } from '@/lib/utils'

interface MaskIconProps {
  src: string
  className?: string
}

export function MaskIcon({ src, className }: MaskIconProps) {
  const mask = `url("${src}") center / contain no-repeat`
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block bg-current', className)}
      style={{ mask, WebkitMask: mask }}
    />
  )
}
