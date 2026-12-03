import facebookSrc from '@/assets/figma/social-facebook-mark.svg'
import google1 from '@/assets/figma/social-google-1.svg'
import google2 from '@/assets/figma/social-google-2.svg'
import google3 from '@/assets/figma/social-google-3.svg'
import google4 from '@/assets/figma/social-google-4.svg'
import google5 from '@/assets/figma/social-google-5.svg'
import google6 from '@/assets/figma/social-google-6.svg'
import google7 from '@/assets/figma/social-google-7.svg'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AuthLayout } from './field-styles'

const GOOGLE_PIECES = [
  { src: google1, inset: '57.68% 17.83% 0 7.11%' },
  { src: google2, inset: '71.33% 17.83% 0 50%' },
  { src: google3, inset: '24.69% 75.25% 24.69% 0' },
  { src: google4, inset: '38.28% 0 11.97% 47.07%' },
  { src: google5, inset: '38.28% 0 11.97% 50%' },
  { src: google6, inset: '0 17.01% 57.68% 7.11%' },
  { src: google7, inset: '0 17.01% 70.51% 50%' },
] as const

function GoogleMark() {
  return (
    <span aria-hidden="true" className="relative block size-5">
      {GOOGLE_PIECES.map((piece) => (
        <img
          key={piece.src}
          src={piece.src}
          alt=""
          className="absolute block max-w-none"
          style={{ inset: piece.inset }}
        />
      ))}
    </span>
  )
}

const SOCIAL_BUTTON =
  'h-10 w-full rounded-[5px] border-border bg-transparent text-[13px] font-medium text-text-secondary'

export function SocialBlock({ layout }: { layout: AuthLayout }) {
  return (
    <div className="flex flex-col">
      <div
        className={cn(
          'flex items-center gap-3 text-[13px]/4 text-foreground',
          layout === 'dialog' && '-mx-20',
        )}
      >
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        <span>Ou continue com</span>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
      <div className={cn('flex flex-col', layout === 'page' ? 'mt-3 gap-4' : 'mt-3 gap-3')}>
        <Button type="button" variant="outline" disabled className={SOCIAL_BUTTON}>
          <GoogleMark />
          Continuar com Google
        </Button>
        <Button type="button" variant="outline" disabled className={SOCIAL_BUTTON}>
          <img src={facebookSrc} alt="" className="size-5" />
          Continuar com Facebook
        </Button>
      </div>
    </div>
  )
}
