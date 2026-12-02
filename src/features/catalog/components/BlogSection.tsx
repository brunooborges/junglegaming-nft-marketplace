import { ComingSoon } from '@/components/layout/ComingSoon'
import { ART_SIZE, BLOG_COPY, BLOG_POSTS } from '../home-content'

/**
 * "Diário da Cunhagem" (Figma 70343:253): vitrine editorial fora do escopo (brief §3). Os cartões
 * não são links: "Ler mais" usa o padrão `ComingSoon` (S3-1), então nada parece quebrado nem finge
 * abrir um artigo.
 */
export function BlogSection() {
  return (
    <section
      aria-labelledby="blog-title"
      className="container-page flex flex-col gap-8 py-6 md:py-10 lg:gap-[38px] lg:pb-24"
    >
      <header className="flex flex-col items-center gap-3 text-center lg:gap-2.5">
        <h2 id="blog-title" className="text-[28px]/9 font-bold">
          {BLOG_COPY.title}
        </h2>
        <p className="text-body text-text-secondary">{BLOG_COPY.subtitle}</p>
      </header>
      {/* Figma: 4 cartões de 268 px alinhados à esquerda dentro dos 1200 px. */}
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 min-[78rem]:grid-cols-[repeat(4,268px)]">
        {BLOG_POSTS.map((post) => (
          <li key={post.title} className="overflow-hidden rounded-lg bg-surface-card">
            <article className="flex h-full flex-col">
              <img
                src={post.image}
                alt={post.imageAlt}
                width={ART_SIZE}
                height={ART_SIZE}
                loading="lazy"
                decoding="async"
                className="h-[195px] w-full object-cover"
              />
              <div className="flex flex-1 flex-col gap-2 p-4 pt-3">
                <p className="text-xs font-medium text-text-secondary">
                  {post.date} &nbsp;|&nbsp; {post.readTime}
                </p>
                <h3 className="-mb-px text-base/[21.5px] font-bold">{post.title}</h3>
                <p className="text-xs/4 font-medium text-text-secondary">{post.excerpt}</p>
                <ComingSoon className="mt-auto text-xs font-bold text-text-accent">
                  Ler mais →
                </ComingSoon>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </section>
  )
}
