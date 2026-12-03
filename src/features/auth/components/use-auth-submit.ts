import { useEffect, useRef, useState, type RefObject } from 'react'
import { errorsFromApi, type FormErrors, type Validation } from '../form-errors'
import type { AuthOutcome } from '../session-manager'

const NO_ERRORS: FormErrors = { fields: {} }

interface AuthSubmit {
  formRef: RefObject<HTMLFormElement | null>
  errors: FormErrors
  isPending: boolean

  submit: <T>(
    validation: Validation<T>,
    run: (data: T) => Promise<AuthOutcome>,
    onSuccess: (outcome: AuthOutcome) => void,
  ) => Promise<void>

  clearField: (field: keyof FormErrors['fields']) => void
}

export function useAuthSubmit(): AuthSubmit {
  const formRef = useRef<HTMLFormElement>(null)
  const inFlight = useRef(false)
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS)
  const [isPending, setIsPending] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  useEffect(() => {
    if (attempt === 0) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempt])

  async function submit<T>(
    validation: Validation<T>,
    run: (data: T) => Promise<AuthOutcome>,
    onSuccess: (outcome: AuthOutcome) => void,
  ): Promise<void> {
    if (inFlight.current) return
    if (!validation.ok) {
      setErrors(validation.errors)
      setAttempt((count) => count + 1)
      return
    }

    inFlight.current = true
    setIsPending(true)
    setErrors(NO_ERRORS)
    let outcome: AuthOutcome
    try {
      outcome = await run(validation.data)
    } catch (error: unknown) {
      if (isMounted.current) {
        setErrors(errorsFromApi(error))
        setAttempt((count) => count + 1)
      }
      return
    } finally {
      inFlight.current = false
      if (isMounted.current) setIsPending(false)
    }
    if (!isMounted.current) return

    try {
      onSuccess(outcome)
    } catch (error: unknown) {
      console.error('[auth] falha ao concluir o login na interface', error)
    }
  }

  return {
    formRef,
    errors,
    isPending,
    submit,
    clearField: (field) => {
      setErrors((current) =>
        current.fields[field] === undefined
          ? current
          : { ...current, fields: { ...current.fields, [field]: undefined } },
      )
    },
  }
}
