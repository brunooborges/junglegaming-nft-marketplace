import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import arrowSrc from '@/assets/figma/promo-arrow-right.svg'
import maskSrc from '@/assets/figma/promo-mask.svg'
import { buttonVariants } from '@/components/ui/button'
import { CATALOG_ANCHOR_ID } from '../anchors'
import { PROMOS } from '../home-content'
import { highlightsQueryOptions } from '../queries'

/**
 * Dois banners editoriais (Figma 70353:241). O texto é estático; a obra de cada um é o NFT real
 * dos destaques (CAT-2), nunca uma imagem fixa. Sem destaques (catálogo vazio, falha) o banner fica
 * só com o texto. "Explorar" leva à grade (`/#catalogo`): é o único destino que existe.
 */
export function PromoCards() {
  const highlights = useQuery(highlightsQueryOptions())
  const items = highlights.data?.items ?? []

  return (
    <section
      aria-label="Destaques editoriais"
      className="container-page py-6 md:py-10 lg:pt-14 lg:pb-[57px]"
    >
      <ul className="grid gap-6 lg:grid-cols-2 min-[78rem]:grid-cols-[repeat(2,586px)] min-[78rem]:justify-between">
        {PROMOS.map((promo, index) => {
          const art = items[index]?.image
          return (
            <li
              key={promo.title}
              className="relative flex min-h-[250px] flex-col overflow-hidden rounded-lg bg-surface-card bg-no-repeat sm:flex-row lg:h-[250px]"
              style={{ backgroundImage: `url("${maskSrc}")`, backgroundSize: '100% 100%' }}
            >
              {art ? (
                <img
                  src={art.src}
                  alt={art.alt}
                  width={art.width}
                  height={art.height}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[292/250] w-full object-cover sm:w-[292px] sm:rounded-l-[18px] sm:rounded-r-none"
                />
              ) : null}
              <div className="flex flex-1 flex-col items-start justify-center gap-3 p-6 sm:items-end sm:text-right">
                <h3 className="text-body-lg/6 font-bold">{promo.title}</h3>
                <p className="text-body/6 text-text-secondary">{promo.text}</p>
                <Link
                  to="/"
                  hash={CATALOG_ANCHOR_ID}
                  className={buttonVariants({
                    className: 'h-10 w-[140px] gap-2 text-body font-medium',
                  })}
                >
                  Explorar
                  <img
                    src={arrowSrc}
                    alt=""
                    aria-hidden="true"
                    width={11}
                    height={13}
                    className="-rotate-90"
                  />
                </Link>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
