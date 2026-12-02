interface HomePageProps {
  /**
   * Em `/login` e `/register` a página fica sob o diálogo e o título é o da tela de auth: um segundo
   * `<title>` deixaria o documento ambíguo.
   */
  withTitle?: boolean
}

/** Placeholder do início; o catálogo chega no Passo 8. */
export function HomePage({ withTitle = true }: HomePageProps) {
  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      {withTitle ? <title>Kurio · Marketplace de NFTs</title> : null}
      <h1 className="text-3xl font-semibold">Marketplace de NFTs</h1>
      <p className="mt-2 text-muted-foreground">O catálogo chega nos próximos passos.</p>
    </section>
  )
}
