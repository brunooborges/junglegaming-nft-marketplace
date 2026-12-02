import type { CollectionSlug } from '@/contracts'

/** Vocabulário pt-BR para os textos gerados da seed. */

export const CREATORS: readonly { name: string; handle: string }[] = [
  { name: 'Luna Ferraz', handle: '@lunaferraz' },
  { name: 'Caio Mendes', handle: '@caiomendes' },
  { name: 'Marina Duarte', handle: '@marinaduarte' },
  { name: 'Theo Albuquerque', handle: '@theoalbuquerque' },
  { name: 'Isadora Vale', handle: '@isadoravale' },
  { name: 'Rafael Nogueira', handle: '@rafanogueira' },
  { name: 'Helena Prado', handle: '@helenaprado' },
  { name: 'Davi Queiroz', handle: '@daviqueiroz' },
  { name: 'Yasmin Cardoso', handle: '@yasmincardoso' },
  { name: 'Otávio Reis', handle: '@otavioreis' },
  { name: 'Bianca Tavares', handle: '@biancatavares' },
  { name: 'Lucas Amorim', handle: '@lucasamorim' },
]

export const DESCRIPTION_SENTENCES: Record<CollectionSlug, readonly string[]> = {
  'arte-digital': [
    'Camadas de cor e luz compõem uma cena que parece respirar na tela.',
    'Uma composição digital pensada para ser vista de perto, com texturas que só aparecem em alta resolução.',
  ],
  fotografia: [
    'Registro em formato original, com tratamento mínimo para preservar a luz do momento.',
    'Uma imagem contemplativa, capturada ao amanhecer e finalizada em laboratório digital.',
  ],
  musica: [
    'Faixa exclusiva com capa animada e direito de audição ilimitada ao colecionador.',
    'Uma composição original em edição limitada, acompanhada de partitura visual.',
  ],
  'arte-3d': [
    'Modelagem tridimensional com iluminação cinematográfica e materiais de alta fidelidade.',
    'Escultura digital pensada para ser girada e explorada em todos os ângulos.',
  ],
  colecionaveis: [
    'Peça de coleção numerada, com acabamento artesanal reproduzido em detalhes.',
    'Item raro de uma série curta, ideal para quem gosta de histórias por trás dos objetos.',
  ],
  generativo: [
    'Cada exemplar nasce de um algoritmo único, com variações impossíveis de repetir.',
    'Arte gerada por código: forma, ritmo e cor mudam a cada semente.',
  ],
  jogos: [
    'Item de jogo com atributos exclusivos, utilizável em mundos parceiros.',
    'Equipamento lendário da temporada, com visual animado e histórico de partidas.',
  ],
  assinaturas: [
    'Acesso por tempo determinado a conteúdos e eventos exclusivos da comunidade.',
    'Passe de assinatura com benefícios renovados a cada ciclo.',
  ],
  utilidade: [
    'Token de acesso com utilidade real: eventos, descontos e experiências presenciais.',
    'Credencial digital que desbloqueia benefícios na rede de parceiros.',
  ],
}

export const ATTRIBUTE_POOLS: Record<string, readonly string[]> = {
  Paleta: ['Âmbar', 'Cobre', 'Esmeralda', 'Violeta', 'Marfim', 'Obsidiana'],
  Raridade: ['Comum', 'Incomum', 'Rara', 'Épica', 'Lendária'],
  Estilo: ['Minimalista', 'Barroco', 'Surreal', 'Abstrato', 'Retrô'],
  Fundo: ['Liso', 'Granulado', 'Degradê', 'Geométrico'],
}
