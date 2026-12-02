import { cn } from 'cn'
import starEmpty from '@/assets/figma/icon-star-empty.svg'
import starFilled from '@/assets/figma/icon-star.svg'
import type { NftDetail } from '@/contracts'
import { ratingStars } from '../edition'
import { formatRatingAverage, ratingCountLabel } from '../format'

interface RatingProps {
  rating: NftDetail['rating']
  /** `stars`: cinco estrelas + texto (desktop). `pill`: "★ 4.8 (19)" (mobile). */
  variant: 'stars' | 'pill'
}

/** Nota média e quantidade de avaliações: só exibição (F5, não há fluxo de avaliação). */
export function Rating({ rating, variant }: RatingProps) {
  if (rating.count === 0) {
    return <p className="text-caption text-text-secondary">Sem avaliações ainda</p>
  }
  const average = formatRatingAverage(rating.average)

  if (variant === 'pill') {
    return (
      <p
        aria-label={`Nota ${average} de 5, ${ratingCountLabel(rating.count)}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary px-2.5 py-0.5 text-caption"
      >
        <img src={starFilled} alt="" aria-hidden="true" className="size-3" />
        <span aria-hidden="true" className="font-bold">
          {average}
        </span>
        <span aria-hidden="true" className="text-text-secondary">
          ({rating.count})
        </span>
      </p>
    )
  }

  const filled = ratingStars(rating.average)
  return (
    <p className="flex items-center gap-2 text-[15px]">
      <span role="img" aria-label={`Nota ${average} de 5`} className="flex gap-1">
        {Array.from({ length: 5 }, (_, position) => (
          <img
            key={position}
            src={position < filled ? starFilled : starEmpty}
            alt=""
            className={cn('size-[15px]')}
          />
        ))}
      </span>
      <span>{ratingCountLabel(rating.count)}</span>
    </p>
  )
}
