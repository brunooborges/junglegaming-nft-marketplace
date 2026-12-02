import type { CollectionSlug, Network } from '@/contracts'

/** As 9 coleções do filtro do Figma, com contagem global estática (O4). Soma = 64. */
export interface CollectionSeed {
  slug: CollectionSlug
  name: string
  count: number
}

export const COLLECTIONS: readonly CollectionSeed[] = [
  { slug: 'arte-digital', name: 'Arte Digital', count: 10 },
  { slug: 'fotografia', name: 'Fotografia', count: 8 },
  { slug: 'musica', name: 'Música', count: 7 },
  { slug: 'arte-3d', name: 'Arte 3D', count: 8 },
  { slug: 'colecionaveis', name: 'Colecionáveis', count: 7 },
  { slug: 'generativo', name: 'Generativo', count: 7 },
  { slug: 'jogos', name: 'Jogos', count: 6 },
  { slug: 'assinaturas', name: 'Assinaturas', count: 5 },
  { slug: 'utilidade', name: 'Utilidade', count: 6 },
]

export function collectionName(slug: CollectionSlug): string {
  const found = COLLECTIONS.find((collection) => collection.slug === slug)
  if (!found) throw new Error(`Coleção desconhecida: ${slug}`)
  return found.name
}

export const CHAINS: readonly { id: Network; name: string; count: number }[] = [
  { id: 'ethereum', name: 'Ethereum', count: 30 },
  { id: 'polygon', name: 'Polygon', count: 20 },
  { id: 'solana', name: 'Solana', count: 14 },
]

/** Nomes das obras por coleção; o primeiro de cada lista é o NFT de referência. */
export const NFT_NAMES: Record<CollectionSlug, readonly string[]> = {
  'arte-digital': [
    'Aurora Cibernética',
    'Fragmentos de Neon',
    'Sonho Líquido',
    'Horizonte Âmbar',
    'Eco Cromático',
    'Mar de Pixels',
    'Rosa dos Ventos Digital',
    'Véu de Cristal',
    'Maré Violeta',
    'Ruínas Luminosas',
  ],
  fotografia: [
    'Neblina na Serra',
    'Luz de Ipanema',
    'Rua Molhada',
    'Sertão Dourado',
    'Retrato em Sépia',
    'Amanhecer Urbano',
    'Cais do Porto',
    'Silêncio Branco',
  ],
  musica: [
    'Batida Estelar',
    'Acorde Infinito',
    'Vinil Cósmico',
    'Ritmo da Chuva',
    'Sinfonia de Cobre',
    'Baixo Profundo',
    'Coral das Ondas',
  ],
  'arte-3d': [
    'Cubo Esmeralda',
    'Esfera Obsidiana',
    'Torre Flutuante',
    'Orquídea Mecânica',
    'Planeta Cobre',
    'Cristal Fractal',
    'Âncora Espacial',
    'Vórtice de Marfim',
  ],
  colecionaveis: [
    'Guardião de Bronze',
    'Máscara Lunar',
    'Dragão de Jade',
    'Relíquia Solar',
    'Totem Ancestral',
    'Coruja Dourada',
    'Selo Imperial',
  ],
  generativo: [
    'Algoritmo Floral',
    'Ondas Pseudoaleatórias',
    'Mosaico Caótico',
    'Órbita Parametrizada',
    'Tecido de Ruído',
    'Fractal de Outono',
    'Cardume Binário',
  ],
  jogos: [
    'Espada do Crepúsculo',
    'Escudo Rúnico',
    'Poção Fulgor',
    'Mapa do Labirinto',
    'Elmo do Vigia',
    'Grimório Perdido',
  ],
  assinaturas: [
    'Passe Aurora',
    'Clube Âmbar',
    'Acesso Premium Kurio',
    'Pacote Colecionador',
    'Assinatura Semestral',
  ],
  utilidade: [
    'Chave de Camarote',
    'Ingresso Festival',
    'Cartão Fidelidade',
    'Voucher Galeria',
    'Credencial de Estúdio',
    'Cupom Atelier',
  ],
}
