import { cn } from 'cn'

interface MaskIconProps {
  /** URL of a single-color SVG; only its alpha is used so the icon follows `currentColor`. */
  src: string
  className?: string
}

/** Decorative icon painted with `currentColor` through a CSS mask, so states stay token-driven. */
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
