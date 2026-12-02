/**
 * Conteúdo editorial estático do início (Figma 70353:242, 70353:241, 70343:253). Não é dado de
 * catálogo: é texto de página, como o do rodapé. As obras dos banners são os mesmos WebP de
 * `public/images/nfts` (o Figma só tem 4 obras, S8-q). Nada aqui simula funcionalidade: os cartões
 * do blog são texto "em breve" (fora do escopo, brief §3).
 */

export const ART_PATHS = [
  '/images/nfts/art-01.webp',
  '/images/nfts/art-02.webp',
  '/images/nfts/art-03.webp',
  '/images/nfts/art-04.webp',
] as const

export const ART_SIZE = 640

export const HERO_COPY = {
  welcome: 'Bem-vindo à Kurio',
  title: ['SEJA DONO DO FUTURO', 'DA ARTE DIGITAL'],
  mobileTitle: ['SEJA DONO DA', 'CULTURA DIGITAL'],
  text: 'Descubra NFTs selecionados de criadores emergentes e consagrados. Colecione arte digital rara, apoie artistas e tenha uma parte da cultura da internet.',
  mobileText: 'Descubra NFTs selecionados de criadores do mundo todo.',
  cta: 'EXPLORAR',
  imageAlt: 'Macaco de óculos escuros e jaqueta verde, arte de destaque da Kurio',
  secondImageAlt: 'Gorila de chapéu e moletom roxo, arte de destaque da Kurio',
} as const

export interface PromoCopy {
  title: string
  text: string
}

export const PROMOS: readonly PromoCopy[] = [
  {
    title: 'Lançamentos gênesis de edição limitada',
    text: 'Colecione edições escassas diretamente dos criadores antes da revelação pública.',
  },
  {
    title: 'Arte digital selecionada e muito mais',
    text: 'Explore novos artistas, coleções verificadas e obras digitais que definem a cultura da web.',
  },
]

export const BLOG_COPY = {
  title: 'Diário da Cunhagem',
  subtitle:
    'Histórias, guias e insights para colecionadores sobre o universo da propriedade digital.',
} as const

export interface BlogPost {
  date: string
  readTime: string
  title: string
  excerpt: string
  image: (typeof ART_PATHS)[number]
  imageAlt: string
}

export const BLOG_POSTS: readonly BlogPost[] = [
  {
    date: '12 de setembro',
    readTime: 'Leitura de 6 min',
    title: 'Como funciona a propriedade de NFTs',
    excerpt: 'Aprenda a colecionar, negociar e verificar ativos digitais.',
    image: ART_PATHS[2],
    imageAlt: 'Gorila de blazer creme',
  },
  {
    date: '13 de setembro',
    readTime: 'Leitura de 2 min',
    title: '10 artistas digitais para acompanhar',
    excerpt: 'Conheça criadores que moldam a cultura digital.',
    image: ART_PATHS[0],
    imageAlt: 'Macaco de óculos escuros e jaqueta verde',
  },
  {
    date: '15 de setembro',
    readTime: 'Leitura de 3 min',
    title: 'Raridade, atributos e procedência',
    excerpt: 'Entenda raridade, procedência, direitos autorais e utilidade.',
    image: ART_PATHS[1],
    imageAlt: 'Gorila de chapéu e moletom roxo',
  },
  {
    date: '15 de setembro',
    readTime: 'Leitura de 2 min',
    title: 'Como proteger sua carteira',
    excerpt: 'Proteja sua carteira, seus ativos e sua identidade.',
    image: ART_PATHS[3],
    imageAlt: 'Orangotango com fones de ouvido verdes',
  },
]
