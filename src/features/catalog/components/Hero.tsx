import { Link } from '@tanstack/react-router'
import dotsSrc from '@/assets/figma/hero-dots.svg'
import { buttonVariants } from '@/components/ui/button'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { ART_PATHS, ART_SIZE, HERO_COPY } from '../home-content'

/** Banner do desktop (Figma 70353:242): texto editorial à esquerda, obra à direita. Some abaixo de md. */
export function Hero() {
  return (
    <section
      aria-label="Boas-vindas"
      className="container-page hidden items-center gap-8 py-10 md:grid md:grid-cols-[1fr_minmax(0,24rem)] lg:grid-cols-[1fr_450px] lg:py-12"
    >
      <div className="flex flex-col gap-5">
        <p className="text-body font-medium tracking-wordmark">{HERO_COPY.welcome}</p>
        <h2 className="text-2xl/10 font-bold lg:text-display">
          {HERO_COPY.title.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h2>
        <p className="max-w-[480px] text-body text-text-secondary">{HERO_COPY.text}</p>
        <Link
          to="/"
          hash={CATALOG_ANCHOR_ID}
          className={buttonVariants({
            className: 'mt-2 h-10 w-fit px-6 text-body font-bold',
          })}
        >
          {HERO_COPY.cta}
        </Link>
      </div>
      <div className="flex flex-col items-center gap-6">
        <img
          src={ART_PATHS[0]}
          alt={HERO_COPY.imageAlt}
          width={ART_SIZE}
          height={ART_SIZE}
          loading="eager"
          fetchPriority="high"
          className="aspect-square w-full max-w-[450px] rounded-3xl object-cover"
        />
        <img src={dotsSrc} alt="" aria-hidden="true" width={40} height={8} />
      </div>
    </section>
  )
}
