import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      <title>Kurio · Marketplace de NFTs</title>
      <h1 className="text-3xl font-semibold">Marketplace de NFTs</h1>
      <p className="mt-2 text-muted-foreground">O catálogo chega nos próximos passos.</p>
    </section>
  )
}
