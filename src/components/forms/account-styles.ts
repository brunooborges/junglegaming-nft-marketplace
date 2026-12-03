export const ACCOUNT_CONTROL =
  'h-10 w-full min-w-0 rounded-[3px] border border-border bg-ink px-4 text-[14px] leading-[22px] text-foreground placeholder:text-secondary focus-visible:border-primary aria-invalid:border-destructive disabled:cursor-not-allowed disabled:text-text-secondary disabled:opacity-100 read-only:text-text-secondary'

export const ACCOUNT_ERROR = 'text-caption text-destructive'

export function focusById(id: string): void {
  document.getElementById(id)?.focus()
}
