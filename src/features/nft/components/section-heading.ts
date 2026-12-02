/**
 * Título de seção do detalhe (Figma 70342:2780 e 70364:239): 17 px, linha de meio pixel (primary a
 * 62 %) na base e, no título ativo das abas, uma barra de 3 px por cima. Largura e alturas do Figma.
 */
export const SECTION_HEADING =
  "relative pb-[8.5px] text-[17px]/6 font-bold text-text-accent after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-bottom after:scale-y-50 after:bg-primary/[0.62] after:content-['']"

/** Barra de 3 px sob o texto do título ativo (a largura é a do texto mais 8 px, como no Figma). */
export const SECTION_HEADING_ACTIVE =
  "relative inline-block pr-2 after:absolute after:inset-x-0 after:-bottom-[8.5px] after:z-10 after:h-[3px] after:bg-primary after:content-['']"
