import { PATHS } from '@/lib/paths'
import type { NavTarget } from './nav'

/** Static footer copy and link map from Figma (node 70492:696). Not catalog data. */

export interface FooterFeature {
  letter: string
  title: string
  text: string
}

export const FOOTER_FEATURES: readonly FooterFeature[] = [
  {
    letter: 'W',
    title: 'Segurança da carteira',
    text: 'Proteja sua carteira e colecione arte digital verificada com confiança.',
  },
  {
    letter: 'C',
    title: 'Criadores em destaque',
    text: 'Conheça artistas, estúdios e comunidades que moldam a cultura digital na rede.',
  },
  {
    letter: 'D',
    title: 'Alertas de lançamentos',
    text: 'Receba calendários de cunhagem, novidades de listas de acesso e análises do mercado.',
  },
]

export const CONTACT = {
  email: 'contato@email.com',
  phoneLabel: '+55 11 4002 8922',
  phoneHref: 'tel:+551140028922',
} as const

/** A footer entry: a real in-app link, or plain text when the target is out of scope (brief §3). */
export interface FooterEntry {
  label: string
  /** In-app path. */
  to?: NavTarget
  /** Collection slug: links to the catalog filtered by that collection. */
  collection?: string
}

export interface FooterColumn {
  title: string
  entries: readonly FooterEntry[]
}

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: 'Meu perfil',
    entries: [
      { label: 'Meu perfil', to: PATHS.profile },
      { label: 'Minha coleção' },
      { label: 'Atividade' },
      { label: 'Estúdio do criador' },
      { label: 'Lista de interesse' },
    ],
  },
  {
    title: 'Central de ajuda',
    entries: [
      { label: 'Central de ajuda' },
      { label: 'Como comprar NFTs' },
      { label: 'Carteira e segurança' },
      { label: 'Política do mercado' },
      { label: 'Denunciar item' },
    ],
  },
  {
    title: 'Coleções',
    entries: [
      { label: 'Arte digital', collection: 'arte-digital' },
      { label: 'Fotografia', collection: 'fotografia' },
      { label: 'Música', collection: 'musica' },
      { label: 'Arte 3D', collection: 'arte-3d' },
      { label: 'Utilidade', collection: 'utilidade' },
    ],
  },
]

export const WALLETS_CHIP = 'METAMASK  •  WALLETCONNECT  •  COINBASE'

export const COPYRIGHT = '© 2026 Kurio. Propriedade digital para todos.'
