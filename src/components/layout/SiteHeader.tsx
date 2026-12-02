import { Link } from '@tanstack/react-router'
import loginSrc from '@/assets/figma/icon-login.svg'
import searchSrc from '@/assets/figma/icon-search.svg'
import { PATHS } from '@/lib/paths'
import { Button } from '@/components/ui/button'
import type { AccountSummary } from './account'
import { AccountLink } from './AccountLink'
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
  /** Linha divisória da base (o quadro do início a tem; carrinho e pagamento, não). */
  showDivider?: boolean
}

/** Ícone de 20 px do Figma; a área de toque (40 px) vem do pseudo-elemento, sem mexer no espaçamento. */
const ICON_LINK =
  'relative isolate inline-flex size-5 items-center justify-center after:absolute after:-inset-2.5 after:-z-10 after:rounded-lg after:transition-colors hover:after:bg-surface-raised'

export function SiteHeader({ cartCount, account, showDivider = true }: SiteHeaderProps) {
  const redirect = useLoginRedirect()

  return (
    <header className="bg-background">
      <div className="relative container-page flex h-14 items-center justify-between gap-4 md:h-[69px] md:items-start md:pt-6">
        <div className="flex flex-1 items-center md:mt-2 md:items-start lg:w-40 lg:flex-none">
          <NavLink
            to={PATHS.home}
            aria-label="Kurio, ir para o início"
            className="rounded-sm text-sm/4 font-bold tracking-wordmark text-foreground"
          >
            KURIO
          </NavLink>
        </div>

        <SectionNav orientation="horizontal" label="Seções do site" className="hidden md:block" />

        <div className="flex flex-1 items-center justify-end gap-3 lg:flex-none">
          <div className="hidden items-center gap-3 md:flex lg:gap-7">
            <NavLink to={PATHS.home} hash="busca" aria-label="Buscar" className={ICON_LINK}>
              <img src={searchSrc} alt="" className="size-5" />
            </NavLink>
            <CartLink count={cartCount} />
            {account ? (
              <>
                <AccountLink account={account} />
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
              <Button asChild className="h-[35px] w-[100px] gap-1 px-0 font-medium">
                <Link to={PATHS.login} search={{ redirect }}>
                  <img src={loginSrc} alt="" className="size-5" />
                  Entrar
                </Link>
              </Button>
            )}
          </div>
          <MobileMenu account={account} />
        </div>

        {showDivider ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 h-px bg-primary/30 md:inset-x-6 md:origin-bottom md:scale-y-50 md:bg-primary/[0.62]"
          />
        ) : null}
      </div>
    </header>
  )
}
