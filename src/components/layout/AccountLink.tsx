import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { PATHS } from '@/lib/paths'
import type { AccountSummary } from './account'

interface AccountLinkProps {
  account: AccountSummary
  className?: string

  onNavigate?: () => void
}

export function AccountLink({ account, className, onNavigate }: AccountLinkProps) {
  return (
    <Link
      to={PATHS.profile}
      onClick={onNavigate}
      className={cn(
        'inline-flex max-w-40 items-center gap-2 rounded-sm text-body text-foreground hover:text-text-accent',
        className,
      )}
    >
      {account.avatarUrl ? (
        <img
          src={account.avatarUrl}
          alt=""
          width={24}
          height={24}
          className="size-6 shrink-0 rounded-full object-cover"
        />
      ) : null}
      <span className="truncate">{account.name}</span>
    </Link>
  )
}
