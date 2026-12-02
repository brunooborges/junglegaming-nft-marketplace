import { useEffect, useRef, useState, type RefObject } from 'react'
import { errorsFromApi, type FormErrors, type Validation } from '../form-errors'
import type { AuthOutcome } from '../session-manager'

const NO_ERRORS: FormErrors = { fields: {} }

interface AuthSubmit {
  formRef: RefObject<HTMLFormElement | null>
  errors: FormErrors
  isPending: boolean
  /** Valida, envia uma vez (sem envio duplo) e leva o foco ao primeiro campo inválido. */
  submit: <T>(
    validation: Validation<T>,
    run: (data: T) => Promise<AuthOutcome>,
    onSuccess: (outcome: AuthOutcome) => void,
  ) => Promise<void>
  /** Limpa o erro de um campo quando o usuário volta a digitar nele. */
  clearField: (field: keyof FormErrors['fields']) => void
}

/** Estado de envio compartilhado por login e cadastro. */
export function useAuthSubmit(): AuthSubmit {
  const formRef = useRef<HTMLFormElement>(null)
  const inFlight = useRef(false)
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS)
  const [isPending, setIsPending] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // Falso depois que o diálogo é dispensado (Esc/X): uma resposta tardia não navega nem avisa.
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  // Depois que os erros renderizam, o foco vai ao primeiro campo marcado como inválido.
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
    // Flag em ref: dois Enter seguidos chegam antes de o React renderizar o botão desabilitado.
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
    // Fora do `try` de cima: uma falha ao navegar ou avisar não é erro de credencial e o login já valeu.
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
