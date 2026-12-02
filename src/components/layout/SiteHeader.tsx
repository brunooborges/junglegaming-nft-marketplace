import { Link } from '@tanstack/react-router'
import loginSrc from '@/assets/figma/icon-login.svg'
import searchSrc from '@/assets/figma/icon-search.svg'
import { PATHS } from '@/lib/paths'
import { Button } from '@/components/ui/button'
import type { AccountSummary } from './account'
import { CartLink } from './CartLink'
import { NavLink } from './NavLink'
import { MobileMenu } from './MobileMenu'
import { SectionNav } from './SectionNav'
import { useLoginRedirect } from './use-login-redirect'

interface SiteHeaderProps {
  /** Items in the cart (from the cart query from Step 11 on); the badge shows only when > 0. */
  cartCount?: number
  /** Logged-in user; `null`/omitted shows the "Entrar" action instead. */
  account?: AccountSummary | null
}

export function SiteHeader({ cartCount, account }: SiteHeaderProps) {
  const redirect = useLoginRedirect()

  return (
    <header className="bg-background">
      <div className="relative container-page flex h-14 items-center justify-between gap-4">
        <div className="flex flex-1 items-center">
          <NavLink
            to={PATHS.home}
            aria-label="Kurio, ir para o início"
            className="rounded-sm text-sm font-bold tracking-wordmark text-foreground"
          >
            KURIO
          </NavLink>
        </div>

        <SectionNav
          orientation="horizontal"
          label="Seções do site"
          className="hidden h-full md:block"
        />

        <div className="flex flex-1 items-center justify-end gap-3">
          <div className="hidden items-center gap-3 md:flex">
            <NavLink
              to={PATHS.home}
              hash="busca"
              aria-label="Buscar"
              className="inline-flex size-10 items-center justify-center rounded-lg transition-colors hover:bg-surface-raised"
            >
              <img src={searchSrc} alt="" className="size-5" />
            </NavLink>
            <CartLink count={cartCount} />
            {account ? (
              <>
                <span className="max-w-40 truncate text-body text-foreground">{account.name}</span>
                <Button
                  type="button"
                  variant="outline"
                  className="h-[35px] px-3 font-medium"
                  onClick={account.onLogout}
                >
                  Sair
                </Button>
              </>
            ) : (
              <Button asChild className="h-[35px] gap-1 px-3 font-medium">
                <Link to={PATHS.login} search={{ redirect }}>
                  <img src={loginSrc} alt="" className="h-[17px] w-[17.8px]" />
                  Entrar
                </Link>
              </Button>
            )}
          </div>
          <MobileMenu account={account} />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 bottom-0 h-px bg-primary/30 md:inset-x-6"
        />
      </div>
    </header>
  )
}
