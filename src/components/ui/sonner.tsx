import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'

/**
 * App-wide toaster, mounted once in the root layout. Sonner renders an `aria-live="polite"`
 * region, so success/info toasts are announced without stealing focus. The design is dark only.
 */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      closeButton
      customAriaLabel="Notificações"
      mobileOffset={{ bottom: 'calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 1rem)' }}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--color-border-soft)',
          '--success-bg': 'var(--popover)',
          '--success-text': 'var(--color-text-accent)',
          '--success-border': 'var(--primary)',
          '--error-bg': 'var(--popover)',
          '--error-text': 'var(--destructive)',
          '--error-border': 'var(--destructive)',
          '--border-radius': 'var(--radius)',
          fontFamily: 'var(--font-sans)',
        } as CSSProperties
      }
      {...props}
      toastOptions={{ closeButtonAriaLabel: 'Fechar notificação', ...props.toastOptions }}
    />
  )
}

export { Toaster }
