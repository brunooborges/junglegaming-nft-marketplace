/** Aviso de sessão expirada (`?reason=expired`). `role="alert"`: é anunciado ao abrir a tela. */
export function ExpiredNotice() {
  return (
    <p
      role="alert"
      className="rounded-[5px] border border-border-soft bg-surface-raised px-4 py-2 text-center text-caption text-text-accent"
    >
      Sua sessão expirou. Entre novamente para continuar.
    </p>
  )
}
