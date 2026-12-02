import { useRouterState } from '@tanstack/react-router'
import { cn } from 'cn'
import {
  CircleAlertIcon,
  DownloadIcon,
  HeartIcon,
  LogOutIcon,
  MapPinIcon,
  ShoppingCartIcon,
  TagIcon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { ComingSoon } from './ComingSoon'
import { NavLink } from './NavLink'

interface AccountShellProps {
  /** O layout não importa `features/`: quem monta a rota entrega a ação de sair. */
  onLogout: () => void
  children: ReactNode
}

const ROW =
  'relative flex h-[45px] w-full items-center gap-[11px] pl-[15px] text-[15px]/[22px] text-text-accent'
const ICON = 'size-5 shrink-0 text-primary'

interface ScopedItem {
  label: string
  to: '/account/profile' | '/account/wallets'
  icon: LucideIcon
}

const ITEMS: readonly ScopedItem[] = [
  { label: 'Dados do perfil', to: '/account/profile', icon: UserRoundIcon },
  { label: 'Carteiras', to: '/account/wallets', icon: MapPinIcon },
]

/** Fora do escopo (brief §3): texto "em breve", nunca link nem botão. */
const OUT_OF_SCOPE: readonly { label: string; icon: LucideIcon }[] = [
  { label: 'Atividade', icon: ShoppingCartIcon },
  { label: 'Lista de interesse', icon: HeartIcon },
  { label: 'Ofertas', icon: TagIcon },
  { label: 'Arquivos baixados', icon: DownloadIcon },
  { label: 'Suporte', icon: CircleAlertIcon },
]

/**
 * Casca das telas da conta (Figma 9:1238 e 9:1670): barra lateral "Meu perfil" de 310 px + conteúdo
 * de 862 px a partir de lg. Abaixo de lg a barra vira uma faixa horizontal só com as telas reais e
 * "Sair" (derivado: não há quadro mobile, FG3).
 */
export function AccountShell({ onLogout, children }: AccountShellProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <div className="container-page flex flex-col gap-6 pt-4 pb-16 lg:flex-row lg:gap-7 lg:pt-8">
      <nav
        aria-label="Conta"
        className="shrink-0 bg-surface-card max-lg:rounded-lg lg:w-[310px] lg:self-start lg:pb-2"
      >
        <p className="hidden h-11 px-2.5 pt-3.5 text-[18px]/7 font-bold text-foreground lg:block">
          Meu perfil
        </p>
        <ul className="flex gap-1 overflow-x-auto p-1 lg:block lg:p-0">
          {ITEMS.map((item) => {
            const isActive = pathname === item.to
            return (
              <li key={item.to} className="max-lg:shrink-0">
                <NavLink
                  to={item.to}
                  isCurrent={isActive}
                  className={cn(
                    ROW,
                    'rounded-md pr-3 transition-colors hover:bg-surface-raised lg:rounded-none',
                    isActive && 'bg-surface-raised lg:bg-transparent',
                  )}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 hidden w-1.5 bg-primary lg:block"
                    />
                  ) : null}
                  <item.icon aria-hidden="true" className={ICON} />
                  {item.label}
                </NavLink>
              </li>
            )
          })}
          {OUT_OF_SCOPE.map((item) => (
            <li key={item.label} className="hidden lg:block">
              <ComingSoon className={cn(ROW, 'text-text-accent')}>
                <item.icon aria-hidden="true" className={ICON} />
                {item.label}
              </ComingSoon>
            </li>
          ))}
          <li className="max-lg:ml-auto max-lg:shrink-0 lg:mt-px lg:border-t lg:border-primary/60">
            <button
              type="button"
              onClick={onLogout}
              className={cn(
                ROW,
                'rounded-md pr-3 font-bold transition-colors hover:bg-surface-raised lg:rounded-none',
              )}
            >
              <LogOutIcon aria-hidden="true" className={ICON} />
              Sair
            </button>
          </li>
        </ul>
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
