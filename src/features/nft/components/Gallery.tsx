import { cn } from 'cn'
import { RadioGroup } from 'radix-ui'
import { useState } from 'react'
import type { ImageRef } from '@/contracts'

interface GalleryProps {
  images: readonly ImageRef[]
  /** Desktop: miniaturas à esquerda (lg+) e imagem em cartão. Mobile: imagem cheia e miniaturas abaixo. */
  layout: 'desktop' | 'mobile'
}

/**
 * Galeria operável por teclado: as miniaturas são um grupo de rádio (Tab entra no grupo, as setas
 * movem e escolhem, como o Radix implementa) e a imagem principal acompanha a escolhida. Com uma só
 * imagem não há faixa de miniaturas (um rádio sozinho seria ruído).
 */
export function Gallery({ images, layout }: GalleryProps) {
  const [index, setIndex] = useState(0)
  const current = images[Math.min(index, images.length - 1)]
  if (current === undefined) return null
  const isDesktop = layout === 'desktop'

  return (
    // `flex-col-reverse`: as miniaturas vêm primeiro no DOM (ordem de Tab) e aparecem abaixo da imagem.
    <div
      className={cn(
        'flex gap-4',
        isDesktop
          ? 'flex-col-reverse lg:min-h-[448px] lg:flex-row lg:items-center lg:gap-7'
          : 'flex-col-reverse',
      )}
    >
      {images.length > 1 ? (
        <RadioGroup.Root
          aria-label="Imagens do NFT"
          value={String(index)}
          onValueChange={(value) => {
            setIndex(Number(value))
          }}
          className={cn(
            'flex',
            isDesktop ? 'gap-4 lg:flex-col lg:self-start' : 'justify-center gap-3',
          )}
        >
          {images.map((image, position) => (
            <RadioGroup.Item
              key={`${image.src}-${String(position)}`}
              value={String(position)}
              aria-label={`Imagem ${String(position + 1)} de ${String(images.length)}`}
              // Seleção segue o foco (padrão de rádio do WAI-ARIA): o Radix só marca o item se a tecla
              // ainda estiver apertada quando o foco chega, o que falha num toque rápido de seta.
              onFocus={() => {
                setIndex(position)
              }}
              className={cn(
                'block shrink-0 cursor-pointer overflow-hidden border border-transparent bg-surface-card opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 data-[state=checked]:border-primary data-[state=checked]:opacity-100',
                isDesktop ? 'size-20 rounded-lg lg:size-[100px]' : 'size-12 rounded-md',
              )}
            >
              <img
                src={image.src}
                alt=""
                width={image.width}
                height={image.height}
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      ) : null}

      <div
        className={cn(
          isDesktop
            ? 'w-full max-w-[444px] rounded-md bg-surface-card p-4 lg:size-[444px] lg:max-w-none lg:shrink-0'
            : 'w-full',
        )}
      >
        <img
          data-testid="gallery-main"
          src={current.src}
          alt={current.alt}
          width={current.width}
          height={current.height}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="aspect-square size-full rounded-3xl object-cover"
        />
      </div>
    </div>
  )
}
