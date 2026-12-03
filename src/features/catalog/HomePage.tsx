import { BlogSection } from './components/BlogSection'
import { Hero } from './components/Hero'
import { HeroMobile } from './components/HeroMobile'
import { HomeCatalog, type SearchChangeHandler } from './components/HomeCatalog'
import { PromoCards } from './components/PromoCards'
import type { CatalogSearch } from './search'

interface HomePageProps {
  withTitle?: boolean

  search?: CatalogSearch

  onSearchChange?: SearchChangeHandler
}

const EMPTY_SEARCH: CatalogSearch = {}

export function HomePage({
  withTitle = true,
  search = EMPTY_SEARCH,
  onSearchChange,
}: HomePageProps) {
  return (
    <>
      {withTitle ? <title>Kurio · Marketplace de NFTs</title> : null}
      <h1 className="sr-only">Marketplace de NFTs</h1>
      <div className="flex flex-col gap-24 pb-24">
        <Hero />
        <HomeCatalog
          search={search}
          {...(onSearchChange ? { onSearchChange } : {})}
          intro={<HeroMobile />}
        />
        <PromoCards />
        <BlogSection />
      </div>
    </>
  )
}
