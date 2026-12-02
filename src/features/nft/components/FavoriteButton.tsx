import { cn } from 'cn'
import { Heart } from 'lucide-react'
import heartSrc from '@/assets/figma/icon-heart.svg'
import { MaskIcon } from '@/components/layout/MaskIcon'
import { Button } from '@/components/ui/button'
import type { FavoriteControl } from '@/features/favorites'

interface FavoriteButtonProps {
  favorite: FavoriteControl
  /** `button`: "Favoritar" do desktop (outline). `icon`: coração redondo do herói mobile. */
  variant: 'button' | 'icon'
}

/**
 * O nome é sempre "Favoritar" e o estado vai em `aria-pressed` (um rótulo que muda junto com o
 * estado seria anunciado em dobro). Durante a mutation o botão fica `aria-disabled`, não `disabled`:
 * o foco não some do botão que acabou de ser acionado.
 */
export function FavoriteButton({ favorite, variant }: FavoriteButtonProps) {
  const { isFavorite, isLoading, isPending, toggle } = favorite
  const icon = isFavorite ? (
    <Heart aria-hidden="true" className="size-5 fill-current" />
  ) : (
    <MaskIcon src={heartSrc} className="size-5" />
  )
  const common = {
    type: 'button' as const,
    'aria-pressed': isFavorite,
    'aria-busy': isPending,
    'aria-disabled': isPending || undefined,
    disabled: isLoading,
    onClick: toggle,
  }

  if (variant === 'icon') {
    return (
      <button
        {...common}
        aria-label="Favoritar"
        className={cn(
          'inline-flex size-9 items-center justify-center rounded-full border border-primary/60 bg-ink/40 text-text-accent backdrop-blur-sm transition-colors hover:bg-surface-raised disabled:opacity-50 aria-disabled:opacity-70',
        )}
      >
        {icon}
      </button>
    )
  }

  return (
    <Button
      {...common}
      variant="outline"
      className="h-10 w-[130px] gap-2 border-primary px-0 text-[14px] font-medium text-text-accent aria-disabled:opacity-70"
    >
      {icon}
      Favoritar
    </Button>
  )
}
