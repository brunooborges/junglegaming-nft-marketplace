import { Link } from '@tanstack/react-router'
import arrowSrc from '@/assets/figma/mobile-hero-arrow-right.svg'
import dotsSrc from '@/assets/figma/mobile-hero-dots.svg'
import maskSrc from '@/assets/figma/mobile-hero-mask.svg'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { ART_PATHS, ART_SIZE, HERO_COPY } from '../home-content'

/** Banner do mobile (Figma 70395:240): 366×190 com duas obras sobrepostas. Só abaixo de md. */
export function HeroMobile() {
  return (
    <section
      aria-label="Boas-vindas"
      className="relative flex min-h-[190px] items-stretch gap-2 overflow-hidden rounded-[30px] bg-no-repeat px-4 py-0 md:hidden"
      style={{ backgroundImage: `url("${maskSrc}")`, backgroundSize: '100% 100%' }}
    >
      {/* Figma 70395:240: textos de 12 px empilhados do topo (o `cn` descarta `text-xs` com classe de cor, então o tamanho vai literal). */}
      <div className="flex min-w-0 flex-1 flex-col pt-1.5">
        <p className="text-[12px]/4 font-medium">{HERO_COPY.welcome}</p>
        <h2 className="mt-[5px] text-body-lg/[1.8125rem] font-bold">
          {HERO_COPY.mobileTitle.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h2>
        <p className="mt-[7px] text-[12px]/[18px] text-text-secondary">{HERO_COPY.mobileText}</p>
        <Link
          to="/"
          hash={CATALOG_ANCHOR_ID}
          className="flex w-fit items-center gap-2 text-[12px]/4 font-bold text-text-accent"
        >
          {HERO_COPY.cta}
          <img
            src={arrowSrc}
            alt=""
            aria-hidden="true"
            width={10}
            height={12}
            className="-rotate-90"
          />
        </Link>
      </div>
      <div className="relative mt-2.5 w-[138px] shrink-0 self-start">
        <img
          src={ART_PATHS[0]}
          alt={HERO_COPY.imageAlt}
          width={ART_SIZE}
          height={ART_SIZE}
          loading="eager"
          className="aspect-square w-full rounded-2xl object-cover"
        />
        <img
          src={ART_PATHS[1]}
          alt={HERO_COPY.secondImageAlt}
          width={ART_SIZE}
          height={ART_SIZE}
          loading="eager"
          className="absolute -bottom-2 left-3.5 size-[58px] rounded-2xl object-cover"
        />
      </div>
      <img
        src={dotsSrc}
        alt=""
        aria-hidden="true"
        width={33}
        height={7}
        className="absolute bottom-1.5 left-1/2 -translate-x-1/2"
      />
    </section>
  )
}
