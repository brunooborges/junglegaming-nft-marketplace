import dotsSrc from '@/assets/figma/hero-dots.svg'
import { buttonVariants } from '@/components/ui/button'
import { Link } from '@tanstack/react-router'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { ART_PATHS, ART_SIZE, HERO_COPY } from '../home-content'

/** Banner do desktop (Figma 70353:242): texto editorial à esquerda, obra à direita. Some abaixo de md. */
export function Hero() {
  return (
    <section
      aria-label="Boas-vindas"
      className="relative container-page hidden items-center gap-8 py-10 md:grid md:grid-cols-[1fr_minmax(0,24rem)] lg:mt-8 lg:grid-cols-[1fr_450px] lg:py-0"
    >
      {/* Figma 70353:242: painel de 1200x450, texto com 40 px de recuo, obra de 450 px à direita. */}
      <div className="flex flex-col lg:self-start lg:pt-[43px] lg:pl-10">
        <p className="text-body/4 font-medium tracking-wordmark">{HERO_COPY.welcome}</p>
        <h2 className="mt-5 text-2xl/10 font-bold lg:mt-[9px] lg:text-display">
          {HERO_COPY.title.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h2>
        <p className="mt-5 max-w-[560px] text-body/6 text-text-secondary lg:mt-[3px]">
          {HERO_COPY.text}
        </p>
        <Link
          to="/"
          hash={CATALOG_ANCHOR_ID}
          className={buttonVariants({
            className: 'mt-6 h-10 w-fit px-6 font-bold lg:mt-8 lg:w-[140px] lg:px-0',
          })}
        >
          {HERO_COPY.cta}
        </Link>
      </div>
      <div className="flex flex-col items-center gap-6 lg:gap-0">
        <img
          src={ART_PATHS[0]}
          alt={HERO_COPY.imageAlt}
          width={ART_SIZE}
          height={ART_SIZE}
          loading="eager"
          fetchPriority="high"
          className="aspect-square w-full max-w-[450px] rounded-[24px] object-cover"
        />
        <img
          src={dotsSrc}
          alt=""
          aria-hidden="true"
          width={40}
          height={8}
          className="lg:absolute lg:top-[399px] lg:left-1/2"
        />
      </div>
    </section>
  )
}
