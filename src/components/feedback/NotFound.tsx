import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { FEEDBACK_SECTION, FEEDBACK_TEXT, FEEDBACK_TITLE } from './feedback-styles'

export function NotFound() {
  return (
    <section aria-labelledby="nao-encontrada-titulo" className={FEEDBACK_SECTION}>
      <title>Página não encontrada · Kurio</title>
      <meta name="robots" content="noindex" />
      <p aria-hidden="true" className="text-caption text-text-secondary">
        Erro 404
      </p>
      <h1 id="nao-encontrada-titulo" className={FEEDBACK_TITLE}>
        Página não encontrada
      </h1>
      <p className={FEEDBACK_TEXT}>O endereço que você tentou abrir não existe ou foi movido.</p>
      <Button asChild>
        <Link to="/">Início</Link>
      </Button>
    </section>
  )
}
