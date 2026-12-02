import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { FEEDBACK_SECTION, FEEDBACK_TEXT, FEEDBACK_TITLE } from './feedback-styles'

/**
 * Router `defaultErrorComponent`: generic pt-BR message (details never reach the UI) + retry.
 * The error itself is logged so a failure is diagnosable from the console.
 */
export function RouteError({ error, reset }: Pick<ErrorComponentProps, 'error' | 'reset'>) {
  const router = useRouter()

  useEffect(() => {
    console.error('[route-error]', error)
  }, [error])

  function handleRetry() {
    reset()
    void router.invalidate()
  }

  return (
    <section role="alert" className={FEEDBACK_SECTION}>
      <title>Algo deu errado · Kurio</title>
      <h1 className={FEEDBACK_TITLE}>Algo deu errado</h1>
      <p className={FEEDBACK_TEXT}>Não foi possível carregar esta página. Tente novamente.</p>
      <Button onClick={handleRetry}>Tentar novamente</Button>
    </section>
  )
}
