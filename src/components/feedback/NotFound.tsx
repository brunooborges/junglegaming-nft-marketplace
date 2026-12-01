import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export function NotFound() {
  return (
    <section
      aria-labelledby="nao-encontrada-titulo"
      className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center"
    >
      <title>Página não encontrada · Kurio</title>
      <p aria-hidden="true" className="text-sm text-muted-foreground">
        Erro 404
      </p>
      <h1 id="nao-encontrada-titulo" className="text-3xl font-semibold">
        Página não encontrada
      </h1>
      <p className="text-muted-foreground">
        O endereço que você tentou abrir não existe ou foi movido.
      </p>
      <Button asChild>
        <Link to="/">Início</Link>
      </Button>
    </section>
  )
}
