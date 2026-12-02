import { Link, useRouter } from '@tanstack/react-router'
import { MenuIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import loginSrc from '@/assets/figma/icon-login.svg'
import { PATHS } from '@/lib/paths'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { SectionNav } from './SectionNav'

/** Below md the section nav collapses into a focus-trapped Sheet opened by the menu button. */
export function MobileMenu() {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  // True while the sheet is closing because a link to *another path* was followed.
  const leavesCurrentPath = useRef(false)

  function handleNavigate(targetPathname: string) {
    leavesCurrentPath.current = targetPathname !== router.state.location.pathname
    setOpen(false)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) leavesCurrentPath.current = false
        setOpen(next)
      }}
    >
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menu">
          <MenuIcon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        // A link to another path makes RouteAnnouncer move focus to the new page: do not steal it
        // back. A link to the current path (or only a hash) does not, so focus returns to the
        // trigger instead of being lost on <body>.
        onCloseAutoFocus={(event) => {
          if (leavesCurrentPath.current) event.preventDefault()
        }}
      >
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription className="sr-only">Seções do site e acesso à conta</SheetDescription>
        </SheetHeader>
        <SectionNav
          orientation="vertical"
          label="Menu principal"
          onNavigate={handleNavigate}
          className="px-2"
        />
        <div className="mt-auto p-4">
          <Button asChild className="w-full">
            <Link
              to={PATHS.login}
              onClick={() => {
                handleNavigate(PATHS.login)
              }}
            >
              <img src={loginSrc} alt="" className="h-[17px] w-[17.8px]" />
              Entrar
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
