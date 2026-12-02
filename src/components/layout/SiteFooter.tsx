import { Link } from '@tanstack/react-router'
import { cn } from 'cn'
import facebookSrc from '@/assets/figma/social-facebook.svg'
import instagramSrc from '@/assets/figma/social-instagram.svg'
import linkedinSrc from '@/assets/figma/social-linkedin.svg'
import twitterSrc from '@/assets/figma/social-twitter.svg'
import youtubeSrc from '@/assets/figma/social-youtube.svg'
import { PATHS } from '@/lib/paths'
import {
  CONTACT,
  COPYRIGHT,
  FOOTER_COLUMNS,
  FOOTER_FEATURES,
  WALLETS_CHIP,
  type FooterColumn,
  type FooterEntry,
} from './footer-content'
import { ComingSoon } from './ComingSoon'
import { linkTo } from './nav'
import { NewsletterForm } from './NewsletterForm'

const SOCIAL_ICONS = [
  { name: 'Facebook', src: facebookSrc },
  { name: 'Instagram', src: instagramSrc },
  { name: 'Twitter', src: twitterSrc },
  { name: 'LinkedIn', src: linkedinSrc },
  { name: 'YouTube', src: youtubeSrc },
] as const

const FOOTER_LINK =
  'inline-block rounded-sm text-body text-foreground transition-colors hover:text-text-accent'

function FooterEntryItem({ entry }: { entry: FooterEntry }) {
  if (entry.to !== undefined) {
    return (
      <Link to={linkTo(entry.to)} className={FOOTER_LINK}>
        {entry.label}
      </Link>
    )
  }
  if (entry.collection !== undefined) {
    return (
      <Link to={PATHS.home} search={{ collections: entry.collection }} className={FOOTER_LINK}>
        {entry.label}
      </Link>
    )
  }
  return <ComingSoon className="inline-block text-body text-foreground">{entry.label}</ComingSoon>
}

function LinkColumn({ column, id }: { column: FooterColumn; id: string }) {
  return (
    <nav aria-labelledby={id}>
      <h2 id={id} className="text-body-lg/4 font-bold">
        {column.title}
      </h2>
      <ul className="mt-2 flex flex-col">
        {column.entries.map((entry) => (
          <li key={entry.label} className="leading-[30px]">
            <FooterEntryItem entry={entry} />
          </li>
        ))}
      </ul>
    </nav>
  )
}

function FeaturesBand() {
  return (
    <div className="bg-surface-card">
      {/* Figma 70492:696: faixa de 1200x250, padding 32; colunas de 265 px e a newsletter de 357 px. */}
      <div className="grid gap-8 px-4 py-8 md:grid-cols-2 md:px-8 lg:h-[250px] lg:grid-cols-[repeat(3,1fr)_1.35fr] lg:gap-0 lg:py-0 lg:pt-8 lg:pr-3.5 min-[78rem]:grid-cols-[264.5px_265.5px_266px_357px]">
        {FOOTER_FEATURES.map((feature, index) => (
          <section
            key={feature.title}
            className={cn(
              'flex flex-col gap-3 lg:self-start lg:px-4',
              index > 0 && 'lg:border-l lg:border-primary',
            )}
          >
            <span
              aria-hidden="true"
              className="flex size-[74px] items-center justify-center rounded-full bg-primary text-heading/8 font-bold text-primary-foreground"
            >
              {feature.letter}
            </span>
            <h2 className="text-[17px]/4 font-bold">{feature.title}</h2>
            <p className="max-w-[204px] text-body text-text-secondary">{feature.text}</p>
          </section>
        ))}
        <section className="flex flex-col gap-3 lg:gap-4 lg:self-start lg:border-l lg:border-primary lg:px-4">
          <h2 className="text-body-lg/4 font-bold">Antecipe-se ao próximo lançamento</h2>
          <NewsletterForm />
        </section>
      </div>
    </div>
  )
}

function BrandBand() {
  return (
    <div className="bg-surface-dark">
      <div className="grid gap-4 px-4 py-8 text-body sm:grid-cols-2 md:px-8 lg:h-[88px] lg:grid-cols-4 lg:items-center lg:gap-8 lg:py-0 min-[78rem]:grid-cols-[repeat(3,210.5px)_228px] min-[78rem]:gap-x-[92px]">
        <p className="text-sm font-bold tracking-wordmark">KURIO</p>
        <p className="whitespace-nowrap">
          Feito para colecionadores,
          <br />
          criadores e cultura
        </p>
        <a
          href={`mailto:${CONTACT.email}`}
          className="w-fit rounded-sm transition-colors hover:text-text-accent"
        >
          {CONTACT.email}
        </a>
        <a
          href={CONTACT.phoneHref}
          className="w-fit rounded-sm transition-colors hover:text-text-accent"
        >
          {CONTACT.phoneLabel}
        </a>
      </div>
    </div>
  )
}

function SocialAndWallets() {
  return (
    <div className="col-span-2 flex flex-col gap-8 md:col-span-1">
      <section aria-labelledby="footer-social" className="flex flex-col gap-5">
        <h2 id="footer-social" className="text-body-lg/4 font-bold">
          Redes sociais
        </h2>
        <ul className="flex flex-wrap gap-2.5">
          {SOCIAL_ICONS.map((icon) => (
            <li key={icon.name}>
              <ComingSoon className="block">
                <img src={icon.src} alt="" className="size-[30px]" />
                <span className="sr-only">{icon.name}</span>
              </ComingSoon>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="footer-wallets" className="flex flex-col gap-3">
        <h2 id="footer-wallets" className="text-body-lg/4 font-bold">
          Carteiras compatíveis
        </h2>
        <p className="flex h-[26px] w-fit items-center rounded-md border border-border-soft bg-surface-dark px-3 text-tiny font-bold tracking-[0.1px] whitespace-pre text-text-accent lg:w-[228px] lg:justify-center lg:px-0">
          {WALLETS_CHIP}
        </p>
      </section>
    </div>
  )
}

export function SiteFooter() {
  return (
    <footer className="md:container-page">
      <FeaturesBand />
      <BrandBand />
      <div className="bg-surface-card">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 px-4 py-8 md:px-8 lg:h-[236px] lg:grid-cols-4 min-[78rem]:grid-cols-[repeat(3,210.5px)_228px] min-[78rem]:gap-x-[92px]">
          {FOOTER_COLUMNS.map((column, index) => (
            <LinkColumn key={column.title} column={column} id={`footer-col-${String(index)}`} />
          ))}
          <SocialAndWallets />
        </div>
      </div>
      <div className="bg-background pb-tabbar">
        <p className="px-4 py-0.5 text-center text-body/[30px] lg:pt-1.5 lg:pb-6">{COPYRIGHT}</p>
      </div>
    </footer>
  )
}
