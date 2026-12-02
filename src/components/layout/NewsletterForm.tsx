import { useId, useState, type SubmitEvent } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const emailSchema = z.email()

type Feedback = { kind: 'invalid' } | { kind: 'unavailable' } | null

/**
 * Newsletter signup is out of scope (brief §3): there is no endpoint, so the form validates the
 * address and then says plainly that nothing was sent. It never shows a success state.
 */
export function NewsletterForm() {
  const inputId = useId()
  const errorId = useId()
  const [feedback, setFeedback] = useState<Feedback>(null)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('email')
    const isValid = typeof value === 'string' && emailSchema.safeParse(value.trim()).success
    setFeedback(isValid ? { kind: 'unavailable' } : { kind: 'invalid' })
  }

  const isInvalid = feedback?.kind === 'invalid'

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col">
      <div className="flex h-10 shadow-[0_0_10px_rgba(10,6,4,0.45)]">
        <label htmlFor={inputId} className="sr-only">
          E-mail
        </label>
        <Input
          id={inputId}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="digite seu e-mail..."
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? errorId : undefined}
          className="rounded-r-none border-0"
        />
        <Button type="submit" className="h-10 w-[85px] rounded-l-none text-body-lg font-bold">
          Enviar
        </Button>
      </div>
      {/* Live regions are mounted up front and only their text changes: a region inserted together
          with its content is not reliably announced. Empty, they take no space (not-empty:mt-3). */}
      <p id={errorId} role="alert" className="text-caption text-destructive not-empty:mt-3">
        {isInvalid ? 'Informe um e-mail válido.' : null}
      </p>
      <p role="status" aria-live="polite" className="text-caption text-text-accent not-empty:mt-3">
        {feedback?.kind === 'unavailable'
          ? 'Newsletter indisponível nesta demonstração. Seu e-mail não foi enviado.'
          : null}
      </p>
      <p className="mt-3 text-caption text-text-secondary">
        Receba lançamentos selecionados, histórias de criadores e novidades do mercado.
      </p>
    </form>
  )
}
