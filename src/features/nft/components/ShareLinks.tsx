import { cn } from 'cn'
import linkedinSrc from '@/assets/figma/share-linkedin.svg'
import messageSrc from '@/assets/figma/share-message.svg'
import twitterSrc from '@/assets/figma/share-twitter.svg'
import { ComingSoon } from '@/components/layout/ComingSoon'

const TARGETS = [
  { name: 'LinkedIn', src: linkedinSrc },
  { name: 'Mensagem', src: messageSrc },
  { name: 'Twitter', src: twitterSrc },
] as const

/**
 * "Compartilhar este NFT:" (Figma). Compartilhar está fora do escopo do desafio: os três ícones são
 * `ComingSoon`, texto inerte com "(em breve)" para leitores de tela, nunca um link que finge enviar.
 */
export function ShareLinks({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-3 text-[15px]', className)}>
      <p className="font-bold">Compartilhar este NFT:</p>
      <ul className="flex items-center gap-3">
        {TARGETS.map((target) => (
          <li key={target.name}>
            <ComingSoon className="inline-flex size-5 items-center justify-center">
              <img src={target.src} alt="" className="max-h-[18px] max-w-[18px]" />
              <span className="sr-only">{target.name}</span>
            </ComingSoon>
          </li>
        ))}
      </ul>
    </div>
  )
}
