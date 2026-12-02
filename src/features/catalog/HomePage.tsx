import { BlogSection } from './components/BlogSection'
import { Hero } from './components/Hero'
import { HeroMobile } from './components/HeroMobile'
import { HomeCatalog, type SearchChangeHandler } from './components/HomeCatalog'
import { PromoCards } from './components/PromoCards'
import type { CatalogSearch } from './search'

interface HomePageProps {
  /**
   * Em `/login` e `/register` a página fica sob o diálogo e o título é o da tela de auth: um segundo
   * `<title>` deixaria o documento ambíguo.
   */
  withTitle?: boolean
  /** Busca validada da URL. Sem ela, a busca padrão. */
  search?: CatalogSearch
  /** A rota navega com a nova busca. Sem ele a página fica inerte (plano de fundo do diálogo). */
  onSearchChange?: SearchChangeHandler
}

const EMPTY_SEARCH: CatalogSearch = {}

/**
 * Início: banner, catálogo (busca, filtros, abas, ordenação, paginação), banners editoriais e blog.
 * Não conhece o roteador: a rota entrega `search` e `onSearchChange` (S8-h), então a mesma página
 * serve de plano de fundo do login sem navegar por conta própria.
 */
export function HomePage({
  withTitle = true,
  search = EMPTY_SEARCH,
  onSearchChange,
}: HomePageProps) {
  return (
    <>
      {withTitle ? <title>Kurio · Marketplace de NFTs</title> : null}
      <h1 className="sr-only">Marketplace de NFTs</h1>
      <Hero />
      <HomeCatalog
        search={search}
        {...(onSearchChange ? { onSearchChange } : {})}
        intro={<HeroMobile />}
      />
      <PromoCards />
      <BlogSection />
    </>
  )
}
